/**
 * Who manages whom. HR, facility admins and group admins manage everyone at
 * their facilities. A senior or head only manages their own team:
 *  - staff with the same role (a Matron manages the nurses), and
 *  - everyone in a department they head (a head of Internal medicine
 *    manages that department's doctors, nurses and others).
 * The Medical Director manages every doctor and consultant at their facility.
 */
import type { ID, Practitioner } from "@/lib/types";
import { isMedicalDirector, roleCan } from "@/lib/permissions";
import { PermissionError } from "./errors";
import { activeOnly, listRecords } from "./records";

type TeamPower = "leave" | "roster" | "hr";
type StaffRef = Pick<Practitioner, "id" | "role" | "departmentId"> & { facilityIds?: ID[] };

/** Does the role itself (not the level) give facility-wide power here? */
function facilityWide(manager: Practitioner, power: TeamPower): boolean {
  if (power === "leave") return roleCan(manager.role, "leave", "approve");
  if (power === "roster") return roleCan(manager.role, "roster", "create");
  return roleCan(manager.role, "hr", "view");
}

/** Departments this person is head of. */
export function headedDepartments(personId: ID): ID[] {
  return activeOnly(listRecords("departments"))
    .filter((d) => d.headId === personId)
    .map((d) => d.id);
}

/** Is `staff` part of the team `manager` looks after for this power? */
export function managesStaff(manager: Practitioner, staff: StaffRef, power: TeamPower): boolean {
  if (facilityWide(manager, power)) return true;
  // The Medical Director looks after the doctors (Medical Officers, residents and consultants) at their facility
  if (isMedicalDirector(manager) && (staff.role === "doctor" || staff.role === "specialist") && (!staff.facilityIds || staff.facilityIds.includes(manager.medicalDirectorOf!))) return true;
  if ((manager.accessLevel ?? "staff") === "staff") return false;
  if (staff.role === manager.role) return true;
  return !!staff.departmentId && headedDepartments(manager.id).includes(staff.departmentId);
}

/**
 * The ids of the people this manager looks after, or null for "everyone at
 * their facilities" (HR and admins). Used to filter lists.
 */
export function teamIds(manager: Practitioner, power: TeamPower): Set<ID> | null {
  if (facilityWide(manager, power)) return null;
  return new Set(
    activeOnly(listRecords("practitioners"))
      .filter((p) => managesStaff(manager, p, power))
      .map((p) => p.id),
  );
}

/** Throw unless the manager looks after this person. */
export function assertManages(manager: Practitioner, staff: StaffRef | undefined, power: TeamPower): void {
  if (!staff || managesStaff(manager, staff, power)) return;
  throw new PermissionError(power === "roster" ? "You can only change the rota for your own team." : "That person is not in your team.");
}
