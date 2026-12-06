/**
 * Users and roles: who can sign in, as what, and where. Every staff member
 * is a user (FHIR Practitioner + PractitionerRole). Changes need a reason and
 * go to the audit log; nothing is deleted.
 */
import type { ID, Practitioner, RoleId } from "@/lib/types";
import { can, CLINICAL_ROLES, PERMISSIONS, REGULATOR_BY_ROLE, RESOURCES, ROLE_LABELS, requiresTwoFactor, type Action, type Resource } from "@/lib/permissions";
import { lagosDate } from "@/lib/utils/time";
import { allowedFacilityIds, assertCan, resolveScope } from "./access";
import { logAudit } from "./audit";
import { NotFoundError, PermissionError, RuleError } from "./errors";
import { getAllFacilities } from "./facilities";
import { activeOnly, findRecord, listRecords, updateRecord } from "./records";
import { userAccessSchema, type UserAccessInput } from "./schemas";
import { getDemoUsers, staffName } from "./staff";

export interface UserRow {
  id: ID;
  name: string;
  staffNumber: string;
  role: RoleId;
  roleLabel: string;
  title: string;
  facilityIds: ID[];
  facilityNames: string[];
  twoFactorEnabled: boolean;
  twoFactorRequired: boolean;
  employmentStatus: Practitioner["employmentStatus"];
  /** Sign-in accounts behind the demo's role picker; their access stays fixed */
  demoAccount: boolean;
  /** Plain-English reason the signed-in admin cannot edit this person, if any */
  locked?: string;
}

export interface UserDesk {
  can: { edit: boolean; makeGroupAdmin: boolean };
  rows: UserRow[];
  /** Facilities the admin may give people */
  facilities: { id: ID; name: string }[];
}

/** Roles an admin can hand out here. HMO reps are set up with their HMO, not here. */
export const ASSIGNABLE_ROLES = (Object.keys(ROLE_LABELS) as RoleId[]).filter((r) => r !== "hmo-rep");

function lockReason(admin: Practitioner, target: Practitioner, demoIds: Set<ID>, mine: ID[]): string | undefined {
  if (target.id === admin.id) return "You cannot change your own access.";
  if (demoIds.has(target.id)) return "This account is used by the demo's role picker, so its access stays fixed.";
  if (target.role === "hmo-rep") return "HMO representatives are set up with their HMO.";
  if (target.employmentStatus === "exited") return "This person has left. HR can bring them back first.";
  if (target.role === "group-super-admin" && admin.role !== "group-super-admin") return "Only a group admin can change another group admin.";
  if (target.role === "facility-admin" && admin.role !== "group-super-admin") return "Only a group admin can change a facility admin.";
  if (!target.facilityIds.every((f) => mine.includes(f))) return "This person also works at a facility you do not manage.";
  return undefined;
}

/** Everyone the admin can see, with what they can do and where. */
export function getUserDesk(): UserDesk {
  const admin = assertCan("users", "view");
  const mine = allowedFacilityIds(admin);
  const facilities = getAllFacilities().filter((f) => mine.includes(f.id));
  const names = new Map(getAllFacilities().map((f) => [f.id, f.name]));
  const demoIds = new Set(getDemoUsers().map((u) => u.id));
  const canEdit = can(admin.role, "users", "update");
  const scope = resolveScope("all");

  const rows = activeOnly(listRecords("practitioners"))
    .filter((p) => p.facilityIds.some((f) => scope.includes(f)))
    .map((p): UserRow => ({
      id: p.id,
      name: staffName(p),
      staffNumber: p.staffNumber,
      role: p.role,
      roleLabel: ROLE_LABELS[p.role],
      title: p.title,
      facilityIds: p.facilityIds,
      facilityNames: p.facilityIds.map((f) => names.get(f) ?? f),
      twoFactorEnabled: p.twoFactorEnabled,
      twoFactorRequired: requiresTwoFactor(p.role),
      employmentStatus: p.employmentStatus,
      demoAccount: demoIds.has(p.id),
      locked: canEdit ? lockReason(admin, p, demoIds, mine) : "Your role can look at users but not change them.",
    }))
    .sort((a, b) => a.roleLabel.localeCompare(b.roleLabel) || a.name.localeCompare(b.name));

  return {
    can: { edit: canEdit, makeGroupAdmin: admin.role === "group-super-admin" },
    rows,
    facilities: facilities.map((f) => ({ id: f.id, name: f.name })),
  };
}

/** Change someone's role, facilities and two-factor setting. */
export function updateUserAccess(id: ID, input: UserAccessInput): Practitioner {
  const admin = assertCan("users", "update");
  const target = findRecord("practitioners", id);
  if (!target || target.recordStatus !== "active") throw new NotFoundError("Staff member", id);
  const data = userAccessSchema.parse(input);
  const mine = allowedFacilityIds(admin);
  const locked = lockReason(admin, target, new Set(getDemoUsers().map((u) => u.id)), mine);
  if (locked) throw new PermissionError(locked);

  // Admin roles hand out access to others, so only a group admin can grant them
  if ((data.role === "group-super-admin" || data.role === "facility-admin") && admin.role !== "group-super-admin") throw new PermissionError(`Only a group admin can make someone a ${ROLE_LABELS[data.role].toLowerCase()}.`);
  // Group admins work everywhere, so they get every facility
  const facilityIds = data.role === "group-super-admin" ? getAllFacilities().map((f) => f.id) : [...new Set(data.facilityIds)];
  if (!facilityIds.every((f) => mine.includes(f))) throw new PermissionError("You can only give access to facilities you manage.");

  // Clinical roles need the right licence, still valid today
  const regulator = REGULATOR_BY_ROLE[data.role];
  if (regulator && (target.licence?.regulator !== regulator || target.licence.expiryDate < lagosDate())) {
    throw new RuleError(`A ${ROLE_LABELS[data.role].toLowerCase()} needs a valid ${regulator} licence on file. Add or renew it in HR first.`);
  }
  if (requiresTwoFactor(data.role) && !data.twoFactorEnabled) throw new RuleError("Clinical staff must use two-factor sign-in.");
  if ((data.role === "group-super-admin" || data.role === "facility-admin") && !data.twoFactorEnabled) throw new RuleError("Admins must use two-factor sign-in.");

  // Do not leave shifts behind at a facility they are being taken off
  const removed = target.facilityIds.filter((f) => !facilityIds.includes(f));
  const today = lagosDate();
  const stranded = activeOnly(listRecords("shifts")).filter((s) => s.practitionerId === id && s.date >= today && removed.includes(s.facilityId));
  if (stranded.length) throw new RuleError(`${staffName(target)} has ${stranded.length} shift${stranded.length === 1 ? "" : "s"} coming up at a facility you are removing. Take them off the roster first.`);

  const changes: string[] = [];
  if (data.role !== target.role) changes.push(`role ${ROLE_LABELS[target.role]} → ${ROLE_LABELS[data.role]}`);
  if (removed.length || facilityIds.some((f) => !target.facilityIds.includes(f))) changes.push("facilities changed");
  if (data.twoFactorEnabled !== target.twoFactorEnabled) changes.push(`two-factor ${data.twoFactorEnabled ? "on" : "off"}`);
  if (!changes.length) throw new RuleError("Nothing has changed.");

  const updated = updateRecord("practitioners", id, { role: data.role, facilityIds, twoFactorEnabled: data.twoFactorEnabled }, admin.id);
  logAudit({ action: "update", resourceType: "PractitionerRole", resourceId: id, facilityId: facilityIds[0], reason: data.reason, summary: `Access for ${staffName(target)}: ${changes.join(", ")}` });
  return updated;
}

export interface RoleMatrixRow {
  role: RoleId;
  label: string;
  clinical: boolean;
  regulator?: string;
  grants: Partial<Record<Resource, readonly Action[]>>;
  users: number;
}

/** Every role and what it may do, for the "Roles and permissions" table. Read only. */
export function getRoleMatrix(): { resources: readonly Resource[]; rows: RoleMatrixRow[] } {
  assertCan("users", "view");
  const staff = activeOnly(listRecords("practitioners")).filter((p) => p.employmentStatus !== "exited");
  return {
    resources: RESOURCES,
    rows: (Object.keys(ROLE_LABELS) as RoleId[]).map((role) => ({
      role,
      label: ROLE_LABELS[role],
      clinical: CLINICAL_ROLES.includes(role),
      regulator: REGULATOR_BY_ROLE[role],
      grants: PERMISSIONS[role],
      users: staff.filter((p) => p.role === role).length,
    })),
  };
}
