/**
 * Users and roles: who can sign in, as what, and where. Every staff member
 * is a user (FHIR Practitioner + PractitionerRole). Changes need a reason and
 * go to the audit log; nothing is deleted.
 */
import type { ID, Practitioner, RoleId } from "@/lib/types";
import { can, canGrantRole, CLINICAL_ROLES, needsTwoFactor, PERMISSIONS, REGULATOR_BY_ROLE, RESOURCES, ROLE_LABELS, requiresTwoFactor, type Action, type Resource } from "@/lib/permissions";
import { addDays, lagosDate } from "@/lib/utils/time";
import { allowedFacilityIds, assertCan, resolveScope } from "./access";
import { logAudit } from "./audit";
import { NotFoundError, PermissionError, RuleError } from "./errors";
import { getHospitalProfile } from "./demo-setup";
import { getAllFacilities, getDepartments } from "./facilities";
import { activeOnly, findRecord, insertRecord, listRecords, updateRecord } from "./records";
import { newStaffSchema, userAccessSchema, type NewStaffInput, type UserAccessInput } from "./schemas";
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
  can: { edit: boolean; add: boolean; makeGroupAdmin: boolean };
  rows: UserRow[];
  /** Facilities the admin may give people, with their departments */
  facilities: { id: ID; name: string; departments: { id: ID; name: string }[] }[];
  /** Roles this admin may hand out */
  grantableRoles: RoleId[];
}

/** Roles an admin can hand out here. HMO reps are set up with their HMO, not here. */
export const ASSIGNABLE_ROLES = (Object.keys(ROLE_LABELS) as RoleId[]).filter((r) => r !== "hmo-rep");

function lockReason(admin: Practitioner, target: Practitioner, demoIds: Set<ID>, mine: ID[]): string | undefined {
  if (target.id === admin.id) return "You cannot change your own access.";
  if (demoIds.has(target.id)) return "This account is used by the demo's role picker, so its access stays fixed.";
  if (target.role === "hmo-rep") return "HMO representatives are set up with their HMO.";
  if (target.employmentStatus === "exited") return "This person has left. HR can bring them back first.";
  if (!canGrantRole(admin.role, target.role)) return `Only ${whoCanGrant(target.role)} can change ${article(target.role)} ${ROLE_LABELS[target.role].toLowerCase()}.`;
  if (!target.facilityIds.every((f) => mine.includes(f))) return "This person also works at a facility you do not manage.";
  return undefined;
}

/** "a group admin" or "a group or facility admin": who may hand out this role. */
function whoCanGrant(role: RoleId): string {
  return canGrantRole("facility-admin", role) ? "a group or facility admin" : "a group admin";
}
const article = (role: RoleId) => (/^[aeiou]/i.test(ROLE_LABELS[role]) ? "an" : "a");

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
    can: { edit: canEdit, add: can(admin.role, "users", "create"), makeGroupAdmin: admin.role === "group-super-admin" },
    rows,
    facilities: facilities.map((f) => ({ id: f.id, name: f.name, departments: getDepartments(f.id).map((d) => ({ id: d.id, name: d.name })) })),
    grantableRoles: ASSIGNABLE_ROLES.filter((r) => canGrantRole(admin.role, r)),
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

  // Roles that hand out access to others can only be given by someone above them
  if (!canGrantRole(admin.role, data.role)) throw new PermissionError(`Only ${whoCanGrant(data.role)} can make someone ${article(data.role)} ${ROLE_LABELS[data.role].toLowerCase()}.`);
  // Group admins work everywhere, so they get every facility
  const facilityIds = data.role === "group-super-admin" ? getAllFacilities().map((f) => f.id) : [...new Set(data.facilityIds)];
  if (!facilityIds.every((f) => mine.includes(f))) throw new PermissionError("You can only give access to facilities you manage.");

  // Clinical roles need the right licence, still valid today
  const regulator = REGULATOR_BY_ROLE[data.role];
  if (regulator && (target.licence?.regulator !== regulator || target.licence.expiryDate < lagosDate())) {
    throw new RuleError(`A ${ROLE_LABELS[data.role].toLowerCase()} needs a valid ${regulator} licence on file. Add or renew it in HR first.`);
  }
  if (requiresTwoFactor(data.role) && !data.twoFactorEnabled) throw new RuleError("Clinical staff must use two-factor sign-in.");
  if (needsTwoFactor(data.role) && !data.twoFactorEnabled) throw new RuleError("Anyone who manages access must use two-factor sign-in.");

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

/** The next staff number, e.g. MDH-0042, using the hospital's code. */
function nextStaffNumber(): string {
  const code = getHospitalProfile().code;
  const pattern = new RegExp(`^${code}-(\\d+)$`);
  const highest = Math.max(0, ...listRecords("practitioners").map((p) => Number(pattern.exec(p.staffNumber)?.[1] ?? 0)));
  return `${code}-${String(highest + 1).padStart(4, "0")}`;
}

/**
 * Add a new staff member and give them a role and facilities. Group and
 * facility admins, administrators and HR can do this, each only for the
 * roles below their own (see canGrantRole) and in facilities they manage.
 */
export function addStaffMember(input: NewStaffInput): Practitioner {
  const admin = assertCan("users", "create");
  const data = newStaffSchema.parse(input);
  if (!canGrantRole(admin.role, data.role)) throw new PermissionError(`Only ${whoCanGrant(data.role)} can make someone ${article(data.role)} ${ROLE_LABELS[data.role].toLowerCase()}.`);

  const mine = allowedFacilityIds(admin);
  // Group admins work everywhere, so they get every facility
  const facilityIds = data.role === "group-super-admin" ? getAllFacilities().map((f) => f.id) : [...new Set(data.facilityIds)];
  if (!facilityIds.every((f) => mine.includes(f))) throw new PermissionError("You can only give access to facilities you manage.");
  if (data.departmentId && !facilityIds.some((f) => getDepartments(f).some((d) => d.id === data.departmentId))) throw new RuleError("Choose a department in one of their facilities.");

  const today = lagosDate();
  if (data.hireDate > addDays(today, 90)) throw new RuleError("The start date cannot be more than 3 months ahead.");
  if (data.hireDate < "1970-01-01") throw new RuleError("Check the start date.");

  // Clinical roles need a practising licence from their regulator, still valid today
  const regulator = REGULATOR_BY_ROLE[data.role];
  let licence: Practitioner["licence"];
  if (regulator) {
    if (!data.licenceNumber || !data.licenceExpiry) throw new RuleError(`${ROLE_LABELS[data.role]}s need their ${regulator} licence number and expiry date.`);
    if (data.licenceExpiry < today) throw new RuleError(`This ${regulator} licence has expired. They must renew it before they can start.`);
    // Nigerian practising licences run for one year
    licence = { number: data.licenceNumber.toUpperCase(), regulator, issuedDate: addDays(data.licenceExpiry, -365), expiryDate: data.licenceExpiry };
  }
  if (needsTwoFactor(data.role) && !data.twoFactorEnabled) throw new RuleError(requiresTwoFactor(data.role) ? "Clinical staff must use two-factor sign-in." : "Anyone who manages access must use two-factor sign-in.");

  // One person, one account: stop the same email or licence being added twice
  const staff = listRecords("practitioners");
  const email = data.email.toLowerCase();
  const sameEmail = staff.find((p) => p.email.toLowerCase() === email);
  if (sameEmail) throw new RuleError(`${staffName(sameEmail)} already uses this email (staff number ${sameEmail.staffNumber}).`);
  const sameLicence = licence && staff.find((p) => p.licence?.regulator === licence.regulator && p.licence.number === licence.number);
  if (sameLicence) throw new RuleError(`This licence number is already on file for ${staffName(sameLicence)}.`);

  const created = insertRecord(
    "practitioners",
    {
      resourceType: "Practitioner",
      facilityId: facilityIds[0],
      staffNumber: nextStaffNumber(),
      name: { prefix: data.prefix, given: data.given, family: data.family },
      gender: data.gender,
      phone: data.phone,
      email,
      role: data.role,
      title: data.title,
      facilityIds,
      departmentId: data.departmentId,
      licence,
      twoFactorEnabled: data.twoFactorEnabled,
      employmentStatus: "active",
      hireDate: data.hireDate,
    },
    admin.id,
    "stf",
  );
  logAudit({ action: "create", resourceType: "Practitioner", resourceId: created.id, facilityId: facilityIds[0], summary: `Added ${staffName(created)} as ${article(data.role)} ${ROLE_LABELS[data.role].toLowerCase()} (${created.staffNumber})` });
  return created;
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
