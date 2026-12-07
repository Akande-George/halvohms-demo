/**
 * Rules for front desk officers.
 *
 * - An outpatient front desk officer can post a patient to any department.
 * - A departmental front desk officer can only post to their own department.
 * - No front desk officer picks the doctor. They send the patient to the
 *   nurses (the queue); a nurse or doctor assigns the doctor later.
 */
import type { FrontDeskType, ID, Practitioner } from "@/lib/types";
import { PermissionError, RuleError } from "./errors";
import { findRecord } from "./records";

export const isFrontDesk = (user: Practitioner) => user.role === "front-desk";

/** The desk a front desk officer works at. Null for every other role. */
export function deskTypeOf(user: Practitioner): FrontDeskType | null {
  if (!isFrontDesk(user)) return null;
  // A departmental desk needs a department; without one, treat them as outpatient
  return user.deskType === "departmental" && user.departmentId ? "departmental" : "outpatient";
}

/** "Outpatient front desk" or "Obstetrics and gynaecology front desk". */
export function deskLabel(user: Practitioner): string | null {
  const type = deskTypeOf(user);
  if (!type) return null;
  if (type === "outpatient") return "Outpatient front desk";
  const department = findRecord("departments", user.departmentId!);
  return `${department?.name ?? "Department"} front desk`;
}

/** Departments this user may post patients to: a list, or "any". */
export function postableDepartments(user: Practitioner): ID[] | "any" {
  return deskTypeOf(user) === "departmental" ? [user.departmentId!] : "any";
}

/** Throw if a departmental desk tries to post outside its department. */
export function assertCanPostTo(user: Practitioner, departmentId: ID): void {
  const allowed = postableDepartments(user);
  if (allowed !== "any" && !allowed.includes(departmentId)) {
    throw new PermissionError("A departmental front desk can only post patients to its own department.");
  }
}

/** Only clinical staff choose the doctor. Front desk sends patients to the nurses. */
export function canAssignDoctor(user: Practitioner): boolean {
  return !isFrontDesk(user);
}

/** Throw if a front desk officer tries to choose the doctor. */
export function assertMayAssignDoctor(user: Practitioner, practitionerId?: ID): void {
  if (practitionerId && !canAssignDoctor(user)) {
    throw new RuleError("Front desk does not assign a doctor. Send the patient to the nurses; a nurse or doctor assigns the doctor.");
  }
}

/** Throw unless the id is an active doctor or specialist at this facility. */
export function assertIsDoctorAt(practitionerId: ID, facilityId: ID): void {
  const p = findRecord("practitioners", practitionerId);
  if (!p || (p.role !== "doctor" && p.role !== "specialist") || p.employmentStatus !== "active" || !p.facilityIds.includes(facilityId)) {
    throw new RuleError("Choose a doctor who works at this facility.");
  }
}
