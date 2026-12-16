/**
 * The Medical Director: one doctor (or consultant) per facility. Every other
 * doctor is a Medical Officer. Appointing a new Medical Director hands the
 * post over, so a facility can never have two.
 */
import type { FacilityScope, ID, Practitioner } from "@/lib/types";
import { can, isMedicalDirector } from "@/lib/permissions";
import { richTextLength } from "@/lib/utils/rich-text";
import { assertCan, assertFacilityAccess, resolveScope } from "./access";
import { logAudit } from "./audit";
import { NotFoundError, RuleError } from "./errors";
import { getAllFacilities } from "./facilities";
import { activeOnly, findRecord, listRecords, updateRecord } from "./records";
import { getDemoUsers, staffName } from "./staff";

const DOCTOR_ROLES = new Set(["doctor", "specialist"]);

/** The current Medical Director of a facility, if there is one. */
export function medicalDirectorOf(facilityId: ID): Practitioner | undefined {
  return activeOnly(listRecords("practitioners")).find((p) => p.medicalDirectorOf === facilityId && p.employmentStatus !== "exited");
}

export interface MedicalDirectorRow {
  facilityId: ID;
  facilityName: string;
  director?: { id: ID; name: string; title: string };
  /** Doctors and consultants working here who could be appointed */
  candidates: { id: ID; name: string; title: string }[];
}

/** Each facility in view with its Medical Director, for the Departments page. */
export function getMedicalDirectors(scope?: FacilityScope): { canAppoint: boolean; rows: MedicalDirectorRow[] } {
  const user = assertCan("hr", "view");
  const ids = resolveScope(scope);
  const doctors = activeOnly(listRecords("practitioners")).filter((p) => DOCTOR_ROLES.has(p.role) && p.employmentStatus === "active");
  const person = (p: Practitioner) => ({ id: p.id, name: staffName(p), title: p.title });
  const rows = getAllFacilities()
    .filter((f) => ids.includes(f.id))
    .map((f) => {
      const director = medicalDirectorOf(f.id);
      return {
        facilityId: f.id,
        facilityName: f.name,
        director: director && person(director),
        candidates: doctors.filter((p) => p.facilityIds.includes(f.id) && p.grade !== "resident" && p.id !== director?.id).map(person).sort((a, b) => a.name.localeCompare(b.name)),
      };
    });
  return { canAppoint: can(user, "users", "update"), rows };
}

/**
 * Appoint the Medical Director of a facility. The person they replace goes
 * back to being a Medical Officer (or consultant). Needs a reason, and is audited.
 */
export function appointMedicalDirector(facilityId: ID, practitionerId: ID, reason: string): Practitioner {
  const user = assertCan("users", "update");
  assertFacilityAccess(user, facilityId, "That facility");
  const facility = findRecord("facilities", facilityId);
  if (!facility) throw new NotFoundError("Facility", facilityId);
  if (richTextLength(reason) < 5) throw new RuleError("Give a short reason, for example the board decision.");

  const chosen = findRecord("practitioners", practitionerId);
  if (!chosen || chosen.recordStatus !== "active" || chosen.employmentStatus !== "active") throw new RuleError("Choose a doctor who is working now.");
  if (!DOCTOR_ROLES.has(chosen.role)) throw new RuleError("The Medical Director must be a doctor or consultant.");
  if (chosen.grade === "resident") throw new RuleError("A doctor in training cannot be Medical Director.");
  if (!chosen.facilityIds.includes(facilityId)) throw new RuleError(`${staffName(chosen)} does not work at ${facility.name}.`);
  if (chosen.medicalDirectorOf === facilityId) throw new RuleError(`${staffName(chosen)} is already the Medical Director here.`);
  if (isMedicalDirector(chosen)) throw new RuleError(`${staffName(chosen)} is already Medical Director of ${findRecord("facilities", chosen.medicalDirectorOf!)?.name ?? "another facility"}.`);

  // The demo's sign-in accounts keep their access fixed
  const demoIds = new Set(getDemoUsers().map((u) => u.id));
  const previous = medicalDirectorOf(facilityId);
  if (demoIds.has(chosen.id) || (previous && demoIds.has(previous.id))) throw new RuleError("This would change an account used by the demo's role picker, so it stays fixed. Try another facility or doctor.");

  if (previous) updateRecord("practitioners", previous.id, { medicalDirectorOf: undefined }, user.id);
  const updated = updateRecord("practitioners", chosen.id, { medicalDirectorOf: facilityId }, user.id);
  logAudit({
    action: "update",
    resourceType: "PractitionerRole",
    resourceId: chosen.id,
    facilityId,
    reason: reason.trim(),
    summary: `${staffName(chosen)} appointed Medical Director of ${facility.name}${previous ? `, replacing ${staffName(previous)}` : ""}`,
  });
  return updated;
}
