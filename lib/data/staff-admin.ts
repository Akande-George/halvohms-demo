/**
 * HR changes to a staff record: contact details and job, licence renewal,
 * and employment status (suspend, exit, bring back). Every change is
 * checked against the HR officer's facilities and written to the audit log.
 */
import type { ID, Practitioner } from "@/lib/types";
import { REGULATOR_BY_ROLE, requiresTwoFactor } from "@/lib/permissions";
import { lagosDate } from "@/lib/utils/time";
import { assertCan, assertFacilityAccess } from "./access";
import { logAudit } from "./audit";
import { NotFoundError, RuleError } from "./errors";
import { findRecord, updateRecord } from "./records";
import {
  employmentStatusSchema,
  licenceRenewalSchema,
  staffProfileSchema,
  type EmploymentStatusInput,
  type LicenceRenewalInput,
  type StaffProfileInput,
} from "./schemas";
import { staffName } from "./staff";

/** Load a staff member the HR user may manage. */
function loadForHr(id: ID): { user: Practitioner; staff: Practitioner } {
  const user = assertCan("hr", "update");
  const staff = findRecord("practitioners", id);
  if (!staff || staff.role === "hmo-rep") throw new NotFoundError("Staff member", id);
  // HR may manage someone working at any facility they are assigned to
  if (!staff.facilityIds.some((f) => user.facilityIds.includes(f))) assertFacilityAccess(user, staff.facilityIds[0], "That staff member");
  return { user, staff };
}

/** Contact details, job title, department and two-factor sign-in. */
export function updateStaffProfile(id: ID, input: StaffProfileInput): Practitioner {
  const { user, staff } = loadForHr(id);
  const data = staffProfileSchema.parse(input);
  if (requiresTwoFactor(staff.role) && !data.twoFactorEnabled) throw new RuleError("Clinical staff must keep two-factor sign-in on, because they open patient records.");
  if (data.departmentId) {
    const department = findRecord("departments", data.departmentId);
    if (!department || !staff.facilityIds.includes(department.facilityId)) throw new RuleError("Choose a department at a facility this person works in.");
  }
  const changed = (["title", "phone", "email", "departmentId", "twoFactorEnabled"] as const).filter((k) => (data[k] || undefined) !== (staff[k] || undefined));
  if (changed.length === 0) throw new RuleError("Nothing has changed.");
  const updated = updateRecord("practitioners", id, { ...data, departmentId: data.departmentId || undefined }, user.id);
  logAudit({ action: "update", resourceType: "Practitioner", resourceId: id, facilityId: staff.facilityIds[0], summary: `Updated ${changed.join(", ")} for ${staffName(staff)}` });
  return updated;
}

/** Record a renewed practising licence. The regulator follows the role. */
export function renewLicence(id: ID, input: LicenceRenewalInput): Practitioner {
  const { user, staff } = loadForHr(id);
  const data = licenceRenewalSchema.parse(input);
  const regulator = REGULATOR_BY_ROLE[staff.role];
  if (!regulator) throw new RuleError("This role does not need a professional licence.");
  if (data.expiryDate <= lagosDate()) throw new RuleError("That licence has already expired. Enter the renewed licence.");
  if (data.issuedDate > lagosDate()) throw new RuleError("The issue date cannot be in the future.");
  if (staff.licence && data.expiryDate <= staff.licence.expiryDate) throw new RuleError("The new expiry date must be later than the current one.");
  const updated = updateRecord("practitioners", id, { licence: { regulator, ...data } }, user.id);
  logAudit({ action: "update", resourceType: "Practitioner", resourceId: id, facilityId: staff.facilityIds[0], summary: `${regulator} licence renewed for ${staffName(staff)} until ${data.expiryDate}` });
  return updated;
}

/**
 * Suspend, record an exit, or bring someone back. The record is never
 * deleted; suspended and exited staff cannot be picked in the demo.
 */
export function setEmploymentStatus(id: ID, input: EmploymentStatusInput): Practitioner {
  const { user, staff } = loadForHr(id);
  const { status, reason } = employmentStatusSchema.parse(input);
  if (staff.id === user.id) throw new RuleError("You cannot change your own employment status.");
  if (staff.employmentStatus === status) throw new RuleError(`${staffName(staff)} is already ${status}.`);
  if (staff.employmentStatus === "exited" && status === "suspended") throw new RuleError("Someone who has left cannot be suspended.");
  const updated = updateRecord("practitioners", id, { employmentStatus: status }, user.id);
  logAudit({ action: "status-change", resourceType: "Practitioner", resourceId: id, facilityId: staff.facilityIds[0], reason, summary: `${staffName(staff)}: ${staff.employmentStatus} → ${status}` });
  return updated;
}
