/**
 * Departments and their heads. Each department (FHIR Organization, part of a
 * facility) can have one head. Being head gives the "head" access level,
 * so the head manages leave and the rota for their department's staff.
 */
import type { Department, ID, Practitioner } from "@/lib/types";
import { can, canGrantRole, LEVEL_EXTRAS, levelLabel, levelsFor, ROLE_LABELS } from "@/lib/permissions";
import { richTextLength } from "@/lib/utils/rich-text";
import { allowedFacilityIds, assertCan, assertFacilityAccess, resolveScope } from "./access";
import { logAudit } from "./audit";
import { NotFoundError, PermissionError, RuleError } from "./errors";
import { getAllFacilities } from "./facilities";
import { activeOnly, findRecord, listRecords, updateRecord } from "./records";
import { getDemoUsers, staffName } from "./staff";

/** Roles that cannot head a department (they do task work or are external). */
const NOT_A_HEAD = new Set(["cleaner", "porter", "hmo-rep"]);

/** The same limits as "Change access": only roles below your own, only people wholly in your facilities. */
function assertManagesAccess(admin: Practitioner, target: Practitioner): void {
  if (!canGrantRole(admin.role, target.role)) throw new PermissionError(`You cannot change the access of ${staffName(target)} (${ROLE_LABELS[target.role].toLowerCase()}).`);
  const mine = allowedFacilityIds(admin);
  if (!target.facilityIds.every((f) => mine.includes(f))) throw new PermissionError(`${staffName(target)} also works at a facility you do not manage. Ask a group admin.`);
}

export interface DepartmentRow {
  department: Department;
  head?: { id: ID; name: string; title: string; levelLabel: string };
  /** Staff whose home department this is */
  staff: { id: ID; name: string; roleLabel: string; title: string }[];
  wards: number;
}

export interface DepartmentDesk {
  can: { setHead: boolean };
  facilities: { id: ID; name: string; rows: DepartmentRow[]; headless: number }[];
  /** People who could head a department, by facility */
  candidates: { id: ID; name: string; roleLabel: string; title: string; facilityIds: ID[]; departmentId?: ID }[];
}

const person = (p: Practitioner) => ({ id: p.id, name: staffName(p), roleLabel: ROLE_LABELS[p.role], title: p.title });

/** Every department at the facilities in view, with its head and staff. */
export function getDepartmentDesk(scope?: string): DepartmentDesk {
  const user = assertCan("hr", "view");
  const ids = resolveScope(scope);
  const staff = activeOnly(listRecords("practitioners")).filter((p) => p.employmentStatus !== "exited");
  const wards = activeOnly(listRecords("wards"));
  const facilities = getAllFacilities()
    .filter((f) => ids.includes(f.id))
    .map((f) => {
      const rows = activeOnly(listRecords("departments"))
        .filter((d) => d.facilityId === f.id)
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((department): DepartmentRow => {
          const head = department.headId ? staff.find((p) => p.id === department.headId) : undefined;
          return {
            department,
            head: head && { ...person(head), levelLabel: levelLabel(head.role, head.accessLevel) },
            staff: staff.filter((p) => p.departmentId === department.id).map(person).sort((a, b) => a.name.localeCompare(b.name)),
            wards: wards.filter((w) => w.departmentId === department.id).length,
          };
        });
      return { id: f.id, name: f.name, rows, headless: rows.filter((r) => !r.head).length };
    });
  return {
    can: { setHead: can(user, "users", "update") },
    facilities,
    candidates: staff
      .filter((p) => p.employmentStatus === "active" && !NOT_A_HEAD.has(p.role) && p.facilityIds.some((f) => ids.includes(f)))
      .map((p) => ({ ...person(p), facilityIds: p.facilityIds, departmentId: p.departmentId }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}

/**
 * Make someone head of a department (or clear the head with `null`).
 * The new head gets the "head" access level for their role. The person they
 * replace drops back one level, unless they still head another department.
 */
export function setDepartmentHead(departmentId: ID, practitionerId: ID | null, reason: string): Department {
  const user = assertCan("users", "update");
  const department = findRecord("departments", departmentId);
  if (!department || department.recordStatus !== "active") throw new NotFoundError("Department", departmentId);
  assertFacilityAccess(user, department.facilityId, "That department");
  if (richTextLength(reason) < 5) throw new RuleError("Give a short reason, for example who appointed them.");
  if ((department.headId ?? null) === practitionerId) throw new RuleError("Nothing has changed.");
  const demoIds = new Set(getDemoUsers().map((u) => u.id));

  let head: Practitioner | undefined;
  if (practitionerId) {
    head = findRecord("practitioners", practitionerId);
    if (!head || head.recordStatus !== "active" || head.employmentStatus !== "active") throw new RuleError("Choose a staff member who is working now.");
    if (NOT_A_HEAD.has(head.role)) throw new RuleError(`${ROLE_LABELS[head.role]}s cannot head a department.`);
    if (!head.facilityIds.includes(department.facilityId)) throw new RuleError(`${staffName(head)} does not work at this facility.`);
    if (head.id === user.id) throw new RuleError("You cannot make yourself head of a department.");
    assertManagesAccess(user, head);
    // Roles with a head level get it; the demo's sign-in accounts keep their access fixed
    const promote = levelsFor(head.role).includes("head") && head.accessLevel !== "head";
    if (promote && demoIds.has(head.id)) throw new RuleError("This account is used by the demo's role picker, so its access stays fixed. Choose someone else.");
    if (promote) updateRecord("practitioners", head.id, { accessLevel: "head" }, user.id);
  }

  // The person replaced drops back one level if they no longer head anything
  const previous = department.headId ? findRecord("practitioners", department.headId) : undefined;
  // Replacing a head changes their access level too, so the admin must be allowed to manage them
  if (previous && previous.recordStatus === "active") assertManagesAccess(user, previous);
  const updated = updateRecord("departments", departmentId, { headId: practitionerId ?? undefined }, user.id);
  let dropped = "";
  if (previous && !demoIds.has(previous.id) && previous.accessLevel === "head" && !activeOnly(listRecords("departments")).some((d) => d.headId === previous.id)) {
    const level = LEVEL_EXTRAS[previous.role]?.senior ? "senior" : "staff";
    updateRecord("practitioners", previous.id, { accessLevel: level }, user.id);
    dropped = `; ${staffName(previous)} is now ${levelLabel(previous.role, level).toLowerCase()}`;
  }

  logAudit({
    action: "update",
    resourceType: "Organization",
    resourceId: departmentId,
    facilityId: department.facilityId,
    reason: reason.trim(),
    summary: head ? `${staffName(head)} made head of ${department.name}${dropped}` : `Head of ${department.name} cleared${dropped}`,
  });
  return updated;
}
