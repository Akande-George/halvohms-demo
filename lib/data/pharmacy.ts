/**
 * E-prescribing and dispensing.
 *
 * Before a prescription is saved we check for:
 *  - allergy: the patient is allergic to this drug or its class (ATC prefix)
 *  - duplicate drug: the patient already has an active prescription for it
 *  - same class: an active drug from the same ATC group (e.g. two calcium-channel blockers)
 * The prescriber must give a reason to override each warning; the reason is saved.
 *
 * Dispensing takes stock from the batch that expires first and puts the drug on the invoice.
 */
import type { FacilityScope, ID, MedicationDispense, MedicationRequest } from "@/lib/types";
import { drugCoding } from "@/lib/codes/atc";
import { findDrug } from "./catalogue";
import { addDaysIso, lagosDate, nowIso } from "@/lib/utils/time";
import { richTextLength } from "@/lib/utils/rich-text";
import { assertCan, assertFacilityAccess, inFacilities, resolveScope } from "./access";
import { logAudit } from "./audit";
import { postCharge } from "./billing";
import { loadEncounter } from "./encounters";
import { NotFoundError, RuleError } from "./errors";
import { availableQuantity, getStockLevels, takeStock, usableBatches, type StockLevel } from "./inventory";
import { activeOnly, findRecord, insertRecord, listRecords, updateRecord } from "./records";
import { prescriptionSchema, type PrescriptionInput } from "./schemas";
import { assertCourseAllowed, bookCourseDoses, cancelRemainingDoses } from "./injections";
import { everyLabel } from "./injection-schedule";

export interface PrescriptionWarning {
  kind: "allergy" | "duplicate" | "same-class";
  /** Shown to the prescriber and stored with the override reason */
  message: string;
  severity: "high" | "medium";
}

/** Days after a course should have ended that we still treat it as current (late refills). */
const REFILL_GRACE_DAYS = 7;

/** Is this prescription still being taken? */
function isCurrent(request: MedicationRequest): boolean {
  if (request.recordStatus !== "active" || request.requestStatus !== "active") return false;
  if (request.dispenseStatus !== "dispensed") return true;
  return addDaysIso(request.authoredAt, request.durationDays + REFILL_GRACE_DAYS) > nowIso();
}

/** Current prescriptions for a patient (used by the warnings and the chart). */
export function getActiveMedications(patientId: ID): MedicationRequest[] {
  assertCan("prescriptions", "view");
  return listRecords("medicationRequests").filter((m) => m.patientId === patientId && isCurrent(m));
}

export function checkPrescriptionWarnings(patientId: ID, drugId: ID): PrescriptionWarning[] {
  const patient = findRecord("patients", patientId);
  const drug = findDrug(drugId);
  if (!patient) throw new NotFoundError("Patient", patientId);
  if (!drug) throw new NotFoundError("Drug", drugId);
  const warnings: PrescriptionWarning[] = [];

  for (const allergy of patient.allergies) {
    const byClass = allergy.atcCode && drug.atcCode.startsWith(allergy.atcCode);
    const byName = allergy.substance.toLowerCase().includes(drug.genericName.toLowerCase());
    if (byClass || byName) {
      warnings.push({ kind: "allergy", severity: "high", message: `Allergy: patient is allergic to ${allergy.substance} (${allergy.reaction}, ${allergy.severity}). ${drug.genericName} is in this group.` });
    }
  }

  for (const current of listRecords("medicationRequests").filter((m) => m.patientId === patientId && isCurrent(m))) {
    if (current.medication.code === drug.atcCode) {
      warnings.push({ kind: "duplicate", severity: "medium", message: `Duplicate: patient already has ${current.genericName} ${current.strength} ${current.frequency}, prescribed ${current.authoredAt.slice(0, 10)}.` });
    } else if (current.medication.code.slice(0, 5) === drug.atcCode.slice(0, 5)) {
      warnings.push({ kind: "same-class", severity: "medium", message: `Same drug class: patient is already on ${current.genericName} (ATC ${current.medication.code.slice(0, 5)}).` });
    }
  }
  return warnings;
}

/**
 * Save a prescription line. If there are warnings, every one must be in
 * `overrides` with a reason, otherwise nothing is saved.
 */
export function prescribe(encounterId: ID, input: PrescriptionInput): MedicationRequest {
  const user = assertCan("prescriptions", "create");
  const data = prescriptionSchema.parse(input);
  const encounter = loadEncounter(encounterId);
  const drug = findDrug(data.drugId);
  if (!drug) throw new NotFoundError("Drug", data.drugId);
  if (drug.recordStatus !== "active") throw new RuleError(`${drug.genericName} ${drug.strength} has been archived in the drug catalogue. Choose another drug.`);

  const warnings = checkPrescriptionWarnings(encounter.patientId, drug.id);
  const overrides = data.overrides ?? [];
  const missing = warnings.filter((w) => !overrides.some((o) => o.warning === w.message));
  if (missing.length > 0) throw new RuleError(`Give a reason to override: ${missing.map((w) => w.message).join(" ")}`);
  const course = data.injectionCourse;
  if (course) assertCourseAllowed(drug.route, course);

  const request = insertRecord(
    "medicationRequests",
    {
      resourceType: "MedicationRequest",
      facilityId: encounter.facilityId,
      patientId: encounter.patientId,
      encounterId,
      drugId: drug.id,
      medication: drugCoding(drug),
      genericName: drug.genericName,
      strength: drug.strength,
      form: drug.form,
      route: drug.route,
      // A clinic course sets how often and for how long from its schedule
      frequency: course ? `${everyLabel(course.everyDays)} at the clinic` : data.frequency,
      dose: data.dose,
      durationDays: course ? (course.doses - 1) * course.everyDays + 1 : data.durationDays,
      injectionCourse: course,
      quantity: data.quantity,
      instructions: data.instructions,
      requestStatus: "active",
      dispenseStatus: "pending",
      requesterId: user.id,
      authoredAt: nowIso(),
      overriddenWarnings: warnings.length ? overrides.filter((o) => warnings.some((w) => w.message === o.warning)) : undefined,
    },
    user.id,
    "mr",
  );
  bookCourseDoses(request, user.id);
  logAudit({
    action: "create",
    resourceType: "MedicationRequest",
    resourceId: request.id,
    patientId: encounter.patientId,
    facilityId: encounter.facilityId,
    reason: warnings.length ? overrides.map((o) => o.reason).join("; ") : undefined,
    summary: `Prescribed ${drug.genericName} ${drug.strength} ${data.dose} ${data.frequency} for ${data.durationDays} days${warnings.length ? ` (overrode ${warnings.length} warning(s))` : ""}`,
  });
  return request;
}

export function cancelPrescription(id: ID, reason: string): MedicationRequest {
  const user = assertCan("prescriptions", "update");
  const request = findRecord("medicationRequests", id);
  if (!request) throw new NotFoundError("Prescription", id);
  assertFacilityAccess(user, request.facilityId, "This prescription");
  if (request.dispenseStatus === "dispensed") throw new RuleError("Already dispensed. Stop it instead of cancelling.");
  const updated = updateRecord("medicationRequests", id, { requestStatus: "cancelled" }, user.id);
  cancelRemainingDoses({ medicationRequestId: id }, reason, user.id);
  logAudit({ action: "status-change", resourceType: "MedicationRequest", resourceId: id, patientId: request.patientId, facilityId: request.facilityId, reason, summary: `Cancelled ${request.genericName}` });
  return updated;
}

/** Stop a long-term or current medicine. */
export function stopMedication(id: ID, reason: string): MedicationRequest {
  const user = assertCan("prescriptions", "update");
  const request = findRecord("medicationRequests", id);
  if (!request) throw new NotFoundError("Prescription", id);
  assertFacilityAccess(user, request.facilityId, "This prescription");
  const updated = updateRecord("medicationRequests", id, { requestStatus: "completed" }, user.id);
  cancelRemainingDoses({ medicationRequestId: id }, reason, user.id);
  logAudit({ action: "status-change", resourceType: "MedicationRequest", resourceId: id, patientId: request.patientId, facilityId: request.facilityId, reason, summary: `Stopped ${request.genericName}` });
  return updated;
}

// ─── Pharmacy queue and dispensing ──────────────────────────────────────

export interface PrescriptionQueueItem {
  request: MedicationRequest;
  /** How much is still to be handed over */
  remaining: number;
  /** Usable stock at this facility */
  inStock: number;
}

function dispensedSoFar(requestId: ID): number {
  return activeOnly(listRecords("medicationDispenses")).filter((d) => d.medicationRequestId === requestId).reduce((t, d) => t + d.quantity, 0);
}

/** Prescriptions waiting at the pharmacy, oldest first. */
export function getPrescriptionQueue(scope?: FacilityScope): PrescriptionQueueItem[] {
  assertCan("dispensing", "view");
  const ids = resolveScope(scope);
  return activeOnly(listRecords("medicationRequests"))
    .filter((m) => inFacilities(m.facilityId, ids) && (m.requestStatus === "active" || m.requestStatus === "on-hold") && m.dispenseStatus !== "dispensed")
    .sort((a, b) => a.authoredAt.localeCompare(b.authoredAt))
    .map((request) => ({ request, remaining: request.quantity - dispensedSoFar(request.id), inStock: availableQuantity(request.facilityId, request.drugId) }));
}

export interface DispenseOptions {
  /** Smaller than what is left for a part dispense when stock is short */
  quantity?: number;
  /** The pharmacist explained dose, timing and side effects to the patient */
  counselled: boolean;
}

/** Which batches a dispense would use (earliest expiry first), without changing anything. */
export function previewDispense(requestId: ID, quantity: number): { batchNumber: string; expiryDate?: string; quantity: number }[] {
  const user = assertCan("dispensing", "view");
  const request = loadPrescription(requestId);
  assertFacilityAccess(user, request.facilityId, "This prescription");
  const plan: { batchNumber: string; expiryDate?: string; quantity: number }[] = [];
  let left = quantity;
  for (const batch of usableBatches(request.facilityId, request.drugId)) {
    if (left <= 0) break;
    const take = Math.min(batch.quantity, left);
    plan.push({ batchNumber: batch.batchNumber, expiryDate: batch.expiryDate, quantity: take });
    left -= take;
  }
  return plan;
}

function loadPrescription(id: ID): MedicationRequest {
  const request = findRecord("medicationRequests", id);
  if (!request || request.recordStatus !== "active") throw new NotFoundError("Prescription", id);
  return request;
}

/**
 * Hand over the medicine. Uses the batches that expire first, records one
 * dispense per batch, and charges the drug to the invoice.
 * Pass a smaller quantity for a part dispense when stock is short.
 */
export function dispense(requestId: ID, options: DispenseOptions): MedicationDispense[] {
  const user = assertCan("dispensing", "create");
  const request = loadPrescription(requestId);
  assertFacilityAccess(user, request.facilityId, "This prescription");
  if (request.requestStatus === "on-hold") throw new RuleError("This prescription is on hold while the prescriber is queried.");
  if (request.requestStatus !== "active" || request.dispenseStatus === "dispensed") throw new RuleError("This prescription is not waiting to be dispensed.");
  if (!options.counselled) throw new RuleError("Confirm you have counselled the patient before handing over.");
  const remaining = request.quantity - dispensedSoFar(requestId);
  const amount = options.quantity ?? remaining;
  if (!Number.isInteger(amount) || amount <= 0 || amount > remaining) throw new RuleError(`Quantity must be between 1 and ${remaining}.`);

  const drug = findDrug(request.drugId)!;
  const taken = takeStock(request.facilityId, "drug", drug.id, amount, "dispense", `Rx ${request.id}`, user.id);
  const { invoice } = postCharge(
    {
      patientId: request.patientId,
      facilityId: request.facilityId,
      encounterId: request.encounterId,
      category: "drug",
      code: drug.id,
      description: `${drug.genericName} ${drug.strength} ${drug.form}`,
      quantity: amount,
      sourceType: "MedicationDispense",
      sourceId: request.id,
    },
    user.id,
  );
  const at = nowIso();
  const dispenses = taken.map(({ batch, quantity: q }) =>
    insertRecord(
      "medicationDispenses",
      { resourceType: "MedicationDispense", facilityId: request.facilityId, patientId: request.patientId, medicationRequestId: request.id, drugId: drug.id, batchId: batch.id, quantity: q, dispenserId: user.id, handedOverAt: at, invoiceId: invoice.id, counselled: true },
      user.id,
      "md",
    ),
  );
  const done = amount === remaining;
  // The prescription stays "active" while the course runs, so duplicate checks still see it
  updateRecord("medicationRequests", requestId, { dispenseStatus: done ? "dispensed" : "partly-dispensed" }, user.id);
  logAudit({ action: "create", resourceType: "MedicationDispense", resourceId: dispenses[0].id, patientId: request.patientId, facilityId: request.facilityId, summary: `Dispensed ${amount} × ${drug.genericName} ${drug.strength}` });
  return dispenses;
}

/**
 * The pharmacist has a question (wrong dose, interaction, drug not stocked):
 * the prescription waits, with the question shown to the prescriber.
 */
export function holdPrescription(id: ID, reason: string): MedicationRequest {
  const user = assertCan("prescriptions", "update");
  const request = loadPrescription(id);
  assertFacilityAccess(user, request.facilityId, "This prescription");
  if (request.requestStatus !== "active" || request.dispenseStatus === "dispensed") throw new RuleError("Only a prescription waiting to be dispensed can be put on hold.");
  // The question may be rich text: count only the words people can see
  if (richTextLength(reason) < 5) throw new RuleError("Write the question for the prescriber.");
  const updated = updateRecord("medicationRequests", id, { requestStatus: "on-hold", hold: { reason: reason.trim(), by: user.id, at: nowIso() } }, user.id);
  logAudit({ action: "status-change", resourceType: "MedicationRequest", resourceId: id, patientId: request.patientId, facilityId: request.facilityId, reason, summary: `Put ${request.genericName} on hold to query the prescriber` });
  return updated;
}

/** The query is answered: the prescription goes back on the queue. The question stays on record in the audit log. */
export function resumePrescription(id: ID, answer: string): MedicationRequest {
  const user = assertCan("prescriptions", "update");
  const request = loadPrescription(id);
  assertFacilityAccess(user, request.facilityId, "This prescription");
  if (request.requestStatus !== "on-hold") throw new RuleError("This prescription is not on hold.");
  if (richTextLength(answer) < 3) throw new RuleError("Write what the prescriber said.");
  const updated = updateRecord("medicationRequests", id, { requestStatus: "active", hold: undefined }, user.id);
  logAudit({ action: "status-change", resourceType: "MedicationRequest", resourceId: id, patientId: request.patientId, facilityId: request.facilityId, reason: answer, summary: `Query answered, ${request.genericName} back on the queue` });
  return updated;
}

/** Take an expired batch off the shelf: its count goes to zero with an "expire" movement. */
export function writeOffExpired(batchId: ID): void {
  const user = assertCan("pharmacy-stock", "update");
  const batch = findRecord("stockBatches", batchId);
  if (!batch || batch.itemType !== "drug") throw new NotFoundError("Drug batch", batchId);
  assertFacilityAccess(user, batch.facilityId, "This batch");
  if (!batch.expiryDate || batch.expiryDate > lagosDate()) throw new RuleError("Only expired batches can be written off here.");
  if (batch.quantity === 0) throw new RuleError("This batch is already empty.");
  updateRecord("stockBatches", batchId, { quantity: 0 }, user.id);
  insertRecord("stockMovements", { facilityId: batch.facilityId, itemType: "drug", itemId: batch.itemId, batchId, movementType: "expire", quantity: -batch.quantity, reference: `Expired ${batch.expiryDate}`, at: nowIso() }, user.id, "mov");
  logAudit({ action: "update", resourceType: "StockBatch", resourceId: batchId, facilityId: batch.facilityId, summary: `Wrote off ${batch.quantity} expired (batch ${batch.batchNumber})` });
}

/** Drug stock by batch and expiry, with low-stock and expiry flags. */
export function getPharmacyStock(filter: { scope?: FacilityScope; lowOnly?: boolean } = {}): StockLevel[] {
  assertCan("pharmacy-stock", "view");
  return getStockLevels({ ...filter, itemType: "drug" });
}
