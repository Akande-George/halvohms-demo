/**
 * Patient lists for the Patients page, and the group-wide master patient
 * index (MPI) lookup.
 *
 * - getPatientList(): patients at the facilities in scope, with a few extra
 *   facts for the table (age, last visit, insurer, admitted or not).
 * - searchGroupIndex(): finds the same person at OTHER facilities of the
 *   group. Only identity is shown (never clinical data), so front desk can
 *   register them here under the same MPI id, and clinicians can ask for
 *   break-glass emergency access.
 */
import type { AuditEvent, FacilityScope, Gender, ID, Patient } from "@/lib/types";
import { canBreakGlass } from "@/lib/permissions";
import { ageInYears } from "@/lib/utils/time";
import { assertCan, assertPatientAccess, canAccessPatient, payerRestriction, resolveScope } from "./access";
import { getPatientAccessLog, logAudit } from "./audit";
import { NotFoundError, PermissionError } from "./errors";
import { getPatients, mrnAt, patientName, type PatientSearch } from "./patients";
import { activeOnly, findRecord, listRecords } from "./records";
import { normaliseNigerianPhone } from "./schemas";
import { requireUser, getSession } from "./session";
import { staffName } from "./staff";

export interface PatientListRow {
  patient: Patient;
  name: string;
  age: number;
  /** MRN at the facility being viewed (or their first one) */
  mrn?: string;
  facilityCodes: string[];
  lastVisitAt?: string;
  payerName?: string;
  admitted: boolean;
  hasAllergies: boolean;
}

/** Patients for the Patients page. Search is audited by getPatients(). */
export function getPatientList(filter: PatientSearch = {}): PatientListRow[] {
  const patients = getPatients(filter);
  const scope = filter.scope ?? getSession()?.activeFacility ?? "all";
  const ids = new Set(patients.map((p) => p.id));
  const encounters = activeOnly(listRecords("encounters")).filter((e) => ids.has(e.patientId));
  const coverages = activeOnly(listRecords("coverages")).filter((c) => ids.has(c.patientId) && c.coverageStatus === "active");
  const facilities = listRecords("facilities");
  const payers = listRecords("payers");

  return patients.map((patient) => {
    const mine = encounters.filter((e) => e.patientId === patient.id);
    const last = mine.reduce<string | undefined>((latest, e) => (!latest || e.periodStart > latest ? e.periodStart : latest), undefined);
    const coverage = coverages.find((c) => c.patientId === patient.id);
    return {
      patient,
      name: patientName(patient),
      age: ageInYears(patient.birthDate),
      mrn: (scope !== "all" ? mrnAt(patient, scope) : undefined) ?? patient.mrns[0]?.mrn,
      facilityCodes: patient.mrns.map((m) => facilities.find((f) => f.id === m.facilityId)?.code.split("-").pop() ?? m.facilityId),
      lastVisitAt: last,
      payerName: coverage ? payers.find((p) => p.id === coverage.payerId)?.name : undefined,
      admitted: mine.some((e) => e.class === "IMP" && e.encounterStatus === "in-progress"),
      hasAllergies: patient.allergies.length > 0,
    };
  });
}

export interface GroupIndexMatch {
  patientId: ID;
  mpiId: string;
  name: string;
  gender: Gender;
  /** Year only: enough to tell people apart, no more */
  birthYear: string;
  /** Where they are registered */
  facilityNames: string[];
  /** Phone ending, so front desk can confirm with the patient */
  phoneEnding: string;
}

/**
 * Search the whole group's MPI for someone NOT registered at the user's
 * facilities. Needs at least 3 letters, or a phone number or MPI id.
 * HMO reps cannot use it. Each search is audited.
 */
export function searchGroupIndex(query: string): GroupIndexMatch[] {
  const user = assertCan("patients", "view");
  if (payerRestriction(user)) throw new PermissionError("HMO accounts cannot search the hospital's patient index.");
  const q = query.trim().toLowerCase();
  if (q.length < 3) return [];
  const phone = normaliseNigerianPhone(q);
  const facilities = listRecords("facilities");
  const rows = activeOnly(listRecords("patients"))
    .filter((p) => !canAccessPatient(user, p))
    .filter((p) => patientName(p).toLowerCase().includes(q) || p.mpiId.toLowerCase() === q || (phone !== null && p.phone === phone))
    .slice(0, 10)
    .map((p) => ({
      patientId: p.id,
      mpiId: p.mpiId,
      name: patientName(p),
      gender: p.gender,
      birthYear: p.birthDate.slice(0, 4),
      facilityNames: p.mrns.map((m) => facilities.find((f) => f.id === m.facilityId)?.name ?? m.facilityId),
      phoneEnding: p.phone.slice(-4),
    }));
  logAudit({ action: "list", resourceType: "Patient", summary: `Searched the group patient index for "${query.trim()}" (${rows.length} found at other facilities)` });
  return rows;
}

/** True if this role may ask for emergency (break-glass) access. */
export function canUseBreakGlass(): boolean {
  return canBreakGlass(requireUser().role);
}

export interface AccessLogRow {
  event: AuditEvent;
  who: string;
  facilityName: string;
}

/**
 * "Who has opened this record": the patient's audit trail, newest first, for
 * the Privacy tab. Staff who can manage consent see it, as the patient may ask
 * them (Nigeria Data Protection Act 2023, right of access).
 */
export function getRecordAccessHistory(patientId: ID, limit = 40): AccessLogRow[] {
  assertCan("consent", "view");
  // Access check without writing another "opened record" entry (the chart already logged one)
  const patient = findRecord("patients", patientId);
  if (!patient) throw new NotFoundError("Patient", patientId);
  assertPatientAccess(patient);
  const facilities = listRecords("facilities");
  return getPatientAccessLog(patientId)
    .slice(0, limit)
    .map((event) => {
      const person = findRecord("practitioners", event.userId);
      return {
        event,
        who: person ? staffName(person) : event.userId === "system" ? "System" : "Unknown user",
        facilityName: event.facilityId ? (facilities.find((f) => f.id === event.facilityId)?.name ?? "") : "Group",
      };
    });
}

/** Facilities the user can register a patient at (for the "Register at" choice). */
export function registrationFacilities(scope?: FacilityScope): { id: ID; name: string }[] {
  assertCan("patients", "create");
  const ids = resolveScope(scope ?? "all");
  return listRecords("facilities")
    .filter((f) => ids.includes(f.id))
    .map((f) => ({ id: f.id, name: f.name }));
}
