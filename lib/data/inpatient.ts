/**
 * Inpatient care: ward and bed map, admission, bed transfer, nursing notes,
 * medication administration record (MAR) and discharge.
 *
 * Discharge charges the bed-days not yet billed, frees the bed for cleaning
 * and creates a cleaning task for the cleaners' task list.
 */
import type { Bed, Encounter, FacilityScope, ID, MedicationAdministration, NursingNote, Patient, Practitioner, Ward } from "@/lib/types";
import { dosesPerDay } from "@/lib/utils/frequency";
import { richTextLength, richTextToPlain } from "@/lib/utils/rich-text";
import { addMinutesIso, ageInYears, nowIso } from "@/lib/utils/time";
import { assertCan, assertFacilityAccess, assertPatientAccess, requireFacility, resolveScope } from "./access";
import { cosignFor } from "./supervision";
import { logAudit } from "./audit";
import { postCharge } from "./billing";
import { loadEncounter, openEncounter } from "./encounters";
import { NotFoundError, RuleError } from "./errors";
import { activeOnly, findRecord, insertRecord, listRecords, updateRecord } from "./records";

export interface WardMap {
  ward: Ward;
  beds: { bed: Bed; patient?: Patient; encounter?: Encounter }[];
  occupied: number;
  available: number;
}

export function getWardMap(scope?: FacilityScope): WardMap[] {
  assertCan("inpatient", "view");
  const ids = resolveScope(scope);
  const beds = activeOnly(listRecords("beds"));
  return activeOnly(listRecords("wards"))
    .filter((w) => ids.includes(w.facilityId))
    .map((ward) => {
      const wardBeds = beds
        .filter((b) => b.wardId === ward.id)
        .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }))
        .map((bed) => ({
          bed,
          patient: bed.patientId ? findRecord("patients", bed.patientId) : undefined,
          encounter: bed.encounterId ? findRecord("encounters", bed.encounterId) : undefined,
        }));
      return {
        ward,
        beds: wardBeds,
        occupied: wardBeds.filter((b) => b.bed.bedStatus === "occupied").length,
        available: wardBeds.filter((b) => b.bed.bedStatus === "available").length,
      };
    });
}

/** Patients currently admitted. */
export function getInpatients(scope?: FacilityScope): Encounter[] {
  assertCan("inpatient", "view");
  const ids = resolveScope(scope);
  return activeOnly(listRecords("encounters")).filter(
    (e) => ids.includes(e.facilityId) && e.class === "IMP" && e.hospitalisation && !e.hospitalisation.dischargedAt,
  );
}

function loadBed(bedId: ID): Bed {
  const bed = findRecord("beds", bedId);
  if (!bed) throw new NotFoundError("Bed", bedId);
  return bed;
}

/** Children (under 16) go to the children's ward; male and female wards take only that sex. */
export function wardRuleProblem(ward: Ward, patient: Patient): string | null {
  const child = ageInYears(patient.birthDate) < 16;
  if (ward.type === "paediatric" && !child) return `${ward.name} is for children under 16.`;
  if (ward.type !== "paediatric" && child && ward.type !== "maternity") return `Admit children to the children's ward, not ${ward.name}.`;
  if (ward.gender !== "mixed" && patient.gender !== ward.gender) return `${ward.name} is a ${ward.gender} ward.`;
  return null;
}

function checkBedFor(bed: Bed, encounter: Encounter): void {
  if (bed.facilityId !== encounter.facilityId) throw new RuleError("Pick a bed in the same facility.");
  if (bed.bedStatus !== "available" && bed.bedStatus !== "reserved") throw new RuleError("That bed is not free.");
  const problem = wardRuleProblem(findRecord("wards", bed.wardId)!, findRecord("patients", encounter.patientId)!);
  if (problem) throw new RuleError(problem);
}

/** Load an encounter and check it is at one of this user's facilities. */
function loadMyEncounter(user: Practitioner, encounterId: ID): Encounter {
  const encounter = loadEncounter(encounterId);
  assertFacilityAccess(user, encounter.facilityId, "This patient's stay");
  return encounter;
}

/**
 * Admit the patient from this encounter into a free (or reserved) bed.
 * Admitting is a doctor's decision, so it needs clinical-notes update as well.
 */
export function admitPatient(encounterId: ID, bedId: ID, reason: string): Encounter {
  const user = assertCan("inpatient", "create");
  assertCan("clinical-notes", "update");
  const encounter = loadMyEncounter(user, encounterId);
  if (encounter.hospitalisation && !encounter.hospitalisation.dischargedAt) throw new RuleError("The patient is already admitted.");
  if (encounter.encounterStatus === "finished" || encounter.encounterStatus === "cancelled") throw new RuleError("This visit is closed. Admit from a new visit.");
  const bed = loadBed(bedId);
  checkBedFor(bed, encounter);
  // The reason may be rich text: count only the words people can see
  if (richTextLength(reason) < 3) throw new RuleError("Give the reason for admission.");

  updateRecord("beds", bedId, { bedStatus: "occupied", patientId: encounter.patientId, encounterId }, user.id);
  const updated = updateRecord(
    "encounters",
    encounterId,
    { class: "IMP", encounterStatus: "in-progress", hospitalisation: { wardId: bed.wardId, bedId, admittedAt: nowIso(), admittedBy: user.id, admissionReason: reason } },
    user.id,
  );
  logAudit({ action: "create", resourceType: "Encounter", resourceId: encounterId, patientId: encounter.patientId, facilityId: encounter.facilityId, summary: `Admitted to bed ${bed.label}: ${richTextToPlain(reason)}` });
  return updated;
}

export function transferBed(encounterId: ID, newBedId: ID): Encounter {
  const user = assertCan("inpatient", "update");
  const encounter = loadMyEncounter(user, encounterId);
  const stay = encounter.hospitalisation;
  if (!stay || stay.dischargedAt) throw new RuleError("The patient is not admitted.");
  if (newBedId === stay.bedId) throw new RuleError("The patient is already in that bed.");
  const newBed = loadBed(newBedId);
  checkBedFor(newBed, encounter);
  // Bill the days on the old ward before moving
  chargeUnbilledBedDays(encounter, user.id);
  updateRecord("beds", stay.bedId, { bedStatus: "cleaning", patientId: null, encounterId: null }, user.id);
  updateRecord("beds", newBedId, { bedStatus: "occupied", patientId: encounter.patientId, encounterId }, user.id);
  const updated = updateRecord("encounters", encounterId, { hospitalisation: { ...stay, wardId: newBed.wardId, bedId: newBedId } }, user.id);
  logAudit({ action: "update", resourceType: "Encounter", resourceId: encounterId, patientId: encounter.patientId, facilityId: encounter.facilityId, summary: `Moved to bed ${newBed.label}` });
  return updated;
}

/**
 * Bed-days are charged per started day since admission. Days already on the
 * invoice (from earlier charges or a ward move) are not charged twice.
 */
export function chargeUnbilledBedDays(encounter: Encounter, actorId: ID): void {
  const stay = encounter.hospitalisation!;
  const ward = findRecord("wards", stay.wardId)!;
  const days = Math.max(1, Math.ceil((Date.now() - Date.parse(stay.admittedAt)) / 86_400_000));
  const billed = listRecords("invoices")
    .filter((i) => i.encounterId === encounter.id && i.invoiceStatus !== "void")
    .flatMap((i) => i.lines)
    .filter((l) => l.category === "bed")
    .reduce((t, l) => t + l.quantity, 0);
  const toBill = days - billed;
  if (toBill <= 0) return;
  postCharge(
    { patientId: encounter.patientId, facilityId: encounter.facilityId, encounterId: encounter.id, category: "bed", code: `BED-${ward.id}`, description: `${ward.name}, ${toBill} day(s)`, quantity: toBill, sourceType: "Bed", sourceId: stay.bedId },
    actorId,
  );
}

export function dischargePatient(encounterId: ID, summary: string, disposition: NonNullable<Encounter["hospitalisation"]>["dischargeDisposition"] = "home"): Encounter {
  const user = assertCan("inpatient", "update");
  assertCan("clinical-notes", "update"); // discharge is the doctor's decision
  const encounter = loadMyEncounter(user, encounterId);
  const stay = encounter.hospitalisation;
  if (!stay || stay.dischargedAt) throw new RuleError("The patient is not admitted.");
  if (richTextLength(summary) < 20) throw new RuleError("Write a discharge summary (diagnosis, treatment, follow-up).");
  // A resident's summary waits for the supervising attending (checked before anything changes)
  const cosign = cosignFor(user);

  chargeUnbilledBedDays(encounter, user.id);
  const at = nowIso();
  const bed = loadBed(stay.bedId);
  updateRecord("beds", bed.id, { bedStatus: "cleaning", patientId: null, encounterId: null }, user.id);
  insertRecord(
    "workTasks",
    { facilityId: encounter.facilityId, taskType: "cleaning", description: "Terminal clean after discharge", location: `${findRecord("wards", stay.wardId)?.name ?? "Ward"}, bed ${bed.label}`, taskStatus: "open", dueAt: addMinutesIso(at, 60) },
    user.id,
    "task",
  );
  insertRecord(
    "documents",
    { resourceType: "DocumentReference", facilityId: encounter.facilityId, patientId: encounter.patientId, encounterId, title: "Discharge summary", kind: "discharge-summary", body: summary, cosign },
    user.id,
    "doc",
  );
  // Doses still scheduled are no longer needed
  for (const dose of listRecords("medicationAdministrations").filter((m) => m.encounterId === encounterId && m.adminStatus === "due")) {
    updateRecord("medicationAdministrations", dose.id, { adminStatus: "held", note: "Patient discharged" }, user.id);
  }
  const updated = updateRecord(
    "encounters",
    encounterId,
    { encounterStatus: "finished", periodEnd: at, hospitalisation: { ...stay, dischargedAt: at, dischargedBy: user.id, dischargeSummary: summary, dischargeDisposition: disposition } },
    user.id,
  );
  logAudit({ action: "status-change", resourceType: "Encounter", resourceId: encounterId, patientId: encounter.patientId, facilityId: encounter.facilityId, summary: `Discharged (${disposition})` });
  return updated;
}

// ─── Nursing notes ──────────────────────────────────────────────────────

export function getNursingNotes(encounterId: ID): NursingNote[] {
  const user = assertCan("nursing-notes", "view");
  loadMyEncounter(user, encounterId);
  return activeOnly(listRecords("nursingNotes")).filter((n) => n.encounterId === encounterId).sort((a, b) => b.writtenAt.localeCompare(a.writtenAt));
}

export function addNursingNote(encounterId: ID, text: string, shift: NursingNote["shift"]): NursingNote {
  const user = assertCan("nursing-notes", "create");
  const encounter = loadMyEncounter(user, encounterId);
  if (!encounter.hospitalisation || encounter.hospitalisation.dischargedAt) throw new RuleError("Nursing notes are for admitted patients.");
  if (richTextLength(text) < 5) throw new RuleError("Write the note.");
  const note = insertRecord("nursingNotes", { facilityId: encounter.facilityId, patientId: encounter.patientId, encounterId, authorId: user.id, writtenAt: nowIso(), shift, text: text.trim() }, user.id, "nn");
  logAudit({ action: "create", resourceType: "NursingNote", resourceId: note.id, patientId: encounter.patientId, facilityId: encounter.facilityId, summary: `Nursing note (${shift} shift)` });
  return note;
}

// ─── Medication administration record ───────────────────────────────────

export function getMar(encounterId: ID): MedicationAdministration[] {
  const user = assertCan("medication-administration", "view");
  loadMyEncounter(user, encounterId);
  return activeOnly(listRecords("medicationAdministrations")).filter((m) => m.encounterId === encounterId).sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
}

/** Put a prescription's doses on the MAR: `count` doses, `everyHours` apart, from `firstDoseAt`. */
export function scheduleDoses(medicationRequestId: ID, firstDoseAt: string, everyHours: number, count: number): MedicationAdministration[] {
  const user = assertCan("medication-administration", "create");
  const request = findRecord("medicationRequests", medicationRequestId);
  if (!request || !request.encounterId) throw new NotFoundError("Prescription", medicationRequestId);
  const encounter = loadMyEncounter(user, request.encounterId);
  if (encounter.class !== "IMP" || !encounter.hospitalisation || encounter.hospitalisation.dischargedAt) throw new RuleError("Doses are only scheduled for admitted patients.");
  if (request.requestStatus !== "active") throw new RuleError("This prescription is not active.");
  if (activeOnly(listRecords("medicationAdministrations")).some((m) => m.medicationRequestId === medicationRequestId && m.adminStatus === "due")) {
    throw new RuleError("This medicine is already on the drug chart.");
  }
  if (count < 1 || count > 60 || everyHours <= 0) throw new RuleError("Check the number of doses and the interval.");
  return Array.from({ length: count }, (_, i) =>
    insertRecord(
      "medicationAdministrations",
      { resourceType: "MedicationAdministration", facilityId: encounter.facilityId, patientId: encounter.patientId, encounterId: encounter.id, medicationRequestId, scheduledAt: addMinutesIso(firstDoseAt, i * everyHours * 60), adminStatus: "due" },
      user.id,
      "mar",
    ),
  );
}

/** Nurse records a dose as given, missed, refused or held. Anything but "given" needs a note. */
export function recordAdministration(marId: ID, adminStatus: Exclude<MedicationAdministration["adminStatus"], "due">, note?: string): MedicationAdministration {
  const user = assertCan("medication-administration", "update");
  const dose = findRecord("medicationAdministrations", marId);
  if (!dose) throw new NotFoundError("Dose", marId);
  assertFacilityAccess(user, dose.facilityId, "This dose");
  if (dose.adminStatus !== "due") throw new RuleError("This dose has already been recorded.");
  // A dose can be given up to an hour early, not more
  if (adminStatus === "given" && Date.parse(dose.scheduledAt) - Date.now() > 60 * 60_000) throw new RuleError("This dose is not due yet (more than an hour early).");
  if (adminStatus !== "given" && !note?.trim()) throw new RuleError("Add a note explaining why the dose was not given.");
  const updated = updateRecord(
    "medicationAdministrations",
    marId,
    { adminStatus, note, administeredAt: adminStatus === "given" ? nowIso() : undefined, administeredBy: adminStatus === "given" ? user.id : undefined },
    user.id,
  );
  const request = findRecord("medicationRequests", dose.medicationRequestId);
  logAudit({ action: "update", resourceType: "MedicationAdministration", resourceId: marId, patientId: dose.patientId, facilityId: dose.facilityId, summary: `${request?.genericName ?? "Dose"} ${adminStatus}` });
  return updated;
}

// ─── Direct admission and schedule suggestions ──────────────────────────

/**
 * Admit straight to a ward (e.g. from emergency or a doctor's call) without
 * an outpatient visit first: opens an inpatient encounter, then admits.
 */
export function admitDirect(input: { patientId: ID; bedId: ID; reason: string; practitionerId: ID }): Encounter {
  const user = assertCan("inpatient", "create");
  assertCan("clinical-notes", "update");
  const bed = loadBed(input.bedId);
  const facilityId = requireFacility(bed.facilityId);
  const patient = findRecord("patients", input.patientId);
  if (!patient) throw new NotFoundError("Patient", input.patientId);
  assertPatientAccess(patient);
  const admitted = activeOnly(listRecords("encounters")).some((e) => e.patientId === patient.id && e.hospitalisation && !e.hospitalisation.dischargedAt);
  if (admitted) throw new RuleError("This patient is already admitted.");
  const ward = findRecord("wards", bed.wardId)!;
  const problem = wardRuleProblem(ward, patient);
  if (problem) throw new RuleError(problem);
  if (richTextLength(input.reason) < 3) throw new RuleError("Give the reason for admission.");
  // The visit reason is shown on one line in lists, so it is saved as plain text
  const encounter = openEncounter({ patientId: patient.id, practitionerId: input.practitionerId, departmentId: ward.departmentId, class: "IMP", reason: richTextToPlain(input.reason).replace(/\s+/g, " ").trim(), facilityId }, user.id);
  return admitPatient(encounter.id, input.bedId, input.reason);
}

/** A sensible drug-chart schedule for a prescription: every 24/n hours, for the course, from the next round hour. */
export function suggestSchedule(frequency: string, durationDays: number): { everyHours: number; count: number; firstDoseAt: string } {
  const perDay = dosesPerDay(frequency) || 1;
  const next = new Date();
  next.setMinutes(0, 0, 0);
  next.setHours(next.getHours() + 1);
  return { everyHours: 24 / perDay, count: Math.min(60, perDay * Math.max(1, durationDays)), firstDoseAt: next.toISOString() };
}
