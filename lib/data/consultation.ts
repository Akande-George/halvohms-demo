/**
 * Everything the doctor needs on one screen during a consultation:
 * the visit, the patient, allergies, today's vital signs, what was
 * diagnosed, ordered and prescribed in this visit, and the background
 * (other active diagnoses and current medicines).
 *
 * The changes themselves are made with saveSoapNote, addDiagnosis,
 * orderLabTest, orderImaging and prescribe.
 */
import type { AllergyIntolerance, Condition, Encounter, ID, MedicationRequest, Observation, Patient, ServiceRequest } from "@/lib/types";
import { can } from "@/lib/permissions";
import { ageInYears } from "@/lib/utils/time";
import { assertCan } from "./access";
import { getEncounter } from "./encounters";
import { mrnAt, patientName } from "./patients";
import { activeOnly, findRecord, listRecords } from "./records";
import { requireUser } from "./session";
import { staffName } from "./staff";
import { recordVisibility } from "./visibility";

export interface Consultation {
  encounter: Encounter;
  patient: Patient;
  name: string;
  age: number;
  mrn?: string;
  payerName?: string;
  allergies: AllergyIntolerance[];
  /** Vital signs taken in this visit, newest first */
  vitals: Observation[];
  diagnoses: Condition[];
  orders: ServiceRequest[];
  /** Lab results for this visit's orders (preliminary or final), keyed by order id. A panel has several. */
  results: Record<ID, Observation[]>;
  prescriptions: MedicationRequest[];
  /** Active diagnoses from earlier visits */
  history: Condition[];
  /** Medicines from earlier visits the patient is still taking */
  currentMedicines: MedicationRequest[];
  doctorName: string;
  departmentName: string;
  /** Visit still open and this user may write notes */
  canWrite: boolean;
  /** The doctor has not yet called the patient in */
  notStarted: boolean;
}

/** Load one visit for the consultation screen. Opening it is audited (getEncounter). */
export function getConsultation(encounterId: ID): Consultation {
  assertCan("clinical-notes", "view");
  const user = requireUser();
  const encounter = getEncounter(encounterId);
  const patient = findRecord("patients", encounter.patientId)!;
  const closed = encounter.encounterStatus === "finished" || encounter.encounterStatus === "cancelled";

  const thisVisit = <T extends { encounterId?: ID }>(rows: T[]) => rows.filter((r) => r.encounterId === encounterId);
  // Same minimum-access rule as the chart: other facilities' records need sharing consent or break-glass
  const { canSee } = recordVisibility(user, patient);
  const mine = <T extends { patientId: ID; facilityId: ID | null }>(rows: T[]) => rows.filter((r) => r.patientId === patient.id && canSee(r.facilityId));
  const conditions = can(user, "diagnoses", "view") ? mine(activeOnly(listRecords("conditions"))) : [];
  const medicines = can(user, "prescriptions", "view") ? mine(activeOnly(listRecords("medicationRequests"))).filter((m) => m.requestStatus === "active" || m.requestStatus === "on-hold") : [];
  const coverage = activeOnly(listRecords("coverages")).find((c) => c.patientId === patient.id && c.coverageStatus === "active");
  const doctor = encounter.practitionerId ? findRecord("practitioners", encounter.practitionerId) : undefined;

  return {
    encounter,
    patient,
    name: patientName(patient),
    age: ageInYears(patient.birthDate),
    mrn: mrnAt(patient, encounter.facilityId),
    payerName: coverage ? findRecord("payers", coverage.payerId)?.name : undefined,
    allergies: patient.allergies,
    vitals: (can(user, "vitals", "view") ? thisVisit(activeOnly(listRecords("observations"))) : [])
      .filter((o) => o.category === "vital-signs")
      .sort((a, b) => b.effectiveAt.localeCompare(a.effectiveAt)),
    diagnoses: thisVisit(conditions),
    orders: thisVisit(activeOnly(listRecords("serviceRequests"))).filter((r) => r.category === "laboratory" || r.category === "imaging"),
    // Results only for roles that may see them (doctors and specialists can)
    results: can(user, "lab-results", "view")
      ? thisVisit(activeOnly(listRecords("observations")))
          .filter((o) => o.category === "laboratory" && o.serviceRequestId)
          .reduce<Record<ID, Observation[]>>((byOrder, o) => {
            (byOrder[o.serviceRequestId!] ??= []).push(o);
            return byOrder;
          }, {})
      : {},
    prescriptions: thisVisit(medicines),
    history: conditions.filter((c) => c.encounterId !== encounterId && c.clinicalStatus === "active"),
    // Still being taken: not yet dispensed, or the course has not ended
    currentMedicines: medicines.filter(
      (m) => m.encounterId !== encounterId && (m.dispenseStatus !== "dispensed" || Date.parse(m.authoredAt) + m.durationDays * 86_400_000 > Date.now()),
    ),
    doctorName: doctor ? staffName(doctor) : "",
    departmentName: findRecord("departments", encounter.departmentId)?.name ?? "",
    canWrite: !closed && can(user, "clinical-notes", "update"),
    notStarted: encounter.encounterStatus !== "in-progress" && !closed,
  };
}
