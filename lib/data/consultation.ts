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
  const conditions = activeOnly(listRecords("conditions")).filter((c) => c.patientId === patient.id);
  const medicines = activeOnly(listRecords("medicationRequests")).filter((m) => m.patientId === patient.id && m.requestStatus === "active");
  const coverage = activeOnly(listRecords("coverages")).find((c) => c.patientId === patient.id && c.coverageStatus === "active");
  const doctor = findRecord("practitioners", encounter.practitionerId);

  return {
    encounter,
    patient,
    name: patientName(patient),
    age: ageInYears(patient.birthDate),
    mrn: mrnAt(patient, encounter.facilityId),
    payerName: coverage ? findRecord("payers", coverage.payerId)?.name : undefined,
    allergies: patient.allergies,
    vitals: thisVisit(activeOnly(listRecords("observations")))
      .filter((o) => o.category === "vital-signs")
      .sort((a, b) => b.effectiveAt.localeCompare(a.effectiveAt)),
    diagnoses: thisVisit(conditions),
    orders: thisVisit(activeOnly(listRecords("serviceRequests"))).filter((r) => r.category === "laboratory" || r.category === "imaging"),
    prescriptions: thisVisit(medicines),
    history: conditions.filter((c) => c.encounterId !== encounterId && c.clinicalStatus === "active"),
    // Still being taken: not yet dispensed, or the course has not ended
    currentMedicines: medicines.filter(
      (m) => m.encounterId !== encounterId && (m.dispenseStatus !== "dispensed" || Date.parse(m.authoredAt) + m.durationDays * 86_400_000 > Date.now()),
    ),
    doctorName: doctor ? staffName(doctor) : "",
    departmentName: findRecord("departments", encounter.departmentId)?.name ?? "",
    canWrite: !closed && can(user.role, "clinical-notes", "update"),
    notStarted: encounter.encounterStatus !== "in-progress" && !closed,
  };
}
