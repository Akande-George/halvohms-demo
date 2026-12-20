/**
 * Lab and imaging orders (FHIR ServiceRequest) and their results
 * (Observation + DiagnosticReport).
 *
 * Lab:     ordered → sample-collected → resulted → authorised
 * Imaging: ordered → resulted (report written) → authorised
 * Placing an order puts its price on the patient's invoice straight away.
 * Cancelling it adds a reversal line.
 */
import type { DiagnosticReport, FacilityScope, ID, ImagingStudyRef, Observation, OrderStage, Practitioner, Regulator, RequestPriority, ServiceRequest } from "@/lib/types";
import { labCoding, resultFields } from "@/lib/codes/loinc";
import { findLabTest } from "./lab-catalogue";
import { assertResultValues, flagSummary, saveResultRecords, type ResultValues } from "./lab-results";
import { findImagingTest, imagingCoding } from "@/lib/codes/procedures";
import { newStudyInstanceUid } from "./imaging";
import { pad } from "@/lib/utils/ids";
import { richTextLength } from "@/lib/utils/rich-text";
import { lagosDate, nowIso } from "@/lib/utils/time";
import { assertCan, assertFacilityAccess, inFacilities, resolveScope } from "./access";
import { logAudit } from "./audit";
import { postCharge, priceFor, reverseCharge } from "./billing";
import { loadEncounter } from "./encounters";
import { NotFoundError, RuleError } from "./errors";
import { activeOnly, findRecord, insertRecord, listRecords, updateRecord } from "./records";

function facilityShortCode(facilityId: ID): string {
  return findRecord("facilities", facilityId)?.code.split("-").pop() ?? "XXX";
}

// ─── Placing orders ─────────────────────────────────────────────────────

export function orderLabTest(encounterId: ID, testIdOrLoinc: string, options: { priority?: RequestPriority; note?: string } = {}): ServiceRequest {
  const user = assertCan("lab-orders", "create");
  const encounter = loadEncounter(encounterId);
  const test = findLabTest(testIdOrLoinc);
  if (!test) throw new NotFoundError("Lab test", testIdOrLoinc);
  if (findRecord("labTests", test.id)?.recordStatus === "archived") throw new RuleError(`${test.shortName} has been archived in the lab catalogue. Choose another test.`);
  // Check the price before saving the order, so a refused order leaves nothing half-saved
  if (!priceFor(encounter.facilityId, test.loinc)) throw new RuleError(`No price is set for ${test.shortName} at this facility. Ask the facility admin to add it to the price list.`);
  const duplicate = activeOnly(listRecords("serviceRequests")).find(
    (r) => r.encounterId === encounterId && r.code.code === test.loinc && r.stage !== "cancelled",
  );
  if (duplicate) throw new RuleError(`${test.shortName} has already been ordered in this visit.`);

  const request = insertRecord(
    "serviceRequests",
    {
      resourceType: "ServiceRequest",
      facilityId: encounter.facilityId,
      patientId: encounter.patientId,
      encounterId,
      category: "laboratory",
      code: labCoding(test),
      priority: options.priority ?? "routine",
      stage: "ordered",
      requesterId: user.id,
      requestedAt: nowIso(),
      clinicalNote: options.note,
    },
    user.id,
    "sr",
  );
  const { invoice } = postCharge(
    { patientId: encounter.patientId, facilityId: encounter.facilityId, encounterId, category: "laboratory", code: test.loinc, description: test.shortName, sourceType: "ServiceRequest", sourceId: request.id },
    user.id,
  );
  logAudit({ action: "create", resourceType: "ServiceRequest", resourceId: request.id, patientId: encounter.patientId, facilityId: encounter.facilityId, summary: `Ordered ${test.shortName} (LOINC ${test.loinc})` });
  return updateRecord("serviceRequests", request.id, { invoiceId: invoice.id }, user.id);
}

export function orderImaging(encounterId: ID, imagingId: ID, options: { priority?: RequestPriority; note?: string } = {}): ServiceRequest {
  const user = assertCan("imaging", "create");
  const encounter = loadEncounter(encounterId);
  const test = findImagingTest(imagingId);
  if (!test) throw new NotFoundError("Imaging test", imagingId);
  // Accession number: the id a PACS uses to match images to this order
  const count = listRecords("serviceRequests").filter((r) => r.category === "imaging" && r.facilityId === encounter.facilityId).length;
  const imaging: ImagingStudyRef = { modality: test.modality, accessionNumber: `ACC${facilityShortCode(encounter.facilityId)}${pad(5_000 + count, 6)}` };

  const request = insertRecord(
    "serviceRequests",
    {
      resourceType: "ServiceRequest",
      facilityId: encounter.facilityId,
      patientId: encounter.patientId,
      encounterId,
      category: "imaging",
      code: imagingCoding(test),
      priority: options.priority ?? "routine",
      stage: "ordered",
      requesterId: user.id,
      requestedAt: nowIso(),
      clinicalNote: options.note,
      imaging,
    },
    user.id,
    "sr",
  );
  const { invoice } = postCharge(
    { patientId: encounter.patientId, facilityId: encounter.facilityId, encounterId, category: "imaging", code: test.code, description: test.name, sourceType: "ServiceRequest", sourceId: request.id },
    user.id,
  );
  logAudit({ action: "create", resourceType: "ServiceRequest", resourceId: request.id, patientId: encounter.patientId, facilityId: encounter.facilityId, summary: `Ordered ${test.name}` });
  return updateRecord("serviceRequests", request.id, { invoiceId: invoice.id }, user.id);
}

function loadRequest(id: ID): ServiceRequest {
  const request = findRecord("serviceRequests", id);
  if (!request || request.recordStatus !== "active") throw new NotFoundError("Order", id);
  return request;
}

export function cancelOrder(id: ID, reason: string): ServiceRequest {
  const request = loadRequest(id);
  const user = assertCan(request.category === "imaging" ? "imaging" : "lab-orders", "create");
  assertFacilityAccess(user, request.facilityId, "This order");
  if (request.stage !== "ordered") throw new RuleError("Only orders that have not been started can be cancelled.");
  reverseCharge("ServiceRequest", id, user.id, "order cancelled");
  logAudit({ action: "status-change", resourceType: "ServiceRequest", resourceId: id, patientId: request.patientId, facilityId: request.facilityId, reason, summary: `Cancelled ${request.code.display}` });
  return updateRecord("serviceRequests", id, { stage: "cancelled" }, user.id);
}

// ─── Work queues ────────────────────────────────────────────────────────

const PRIORITY_ORDER: Record<RequestPriority, number> = { stat: 0, urgent: 1, routine: 2 };

function queue(category: "laboratory" | "imaging", filter: { scope?: FacilityScope; stages?: OrderStage[] }): ServiceRequest[] {
  const ids = resolveScope(filter.scope);
  const stages = filter.stages ?? ["ordered", "sample-collected", "in-progress", "resulted"];
  return activeOnly(listRecords("serviceRequests"))
    .filter((r) => r.category === category && inFacilities(r.facilityId, ids) && stages.includes(r.stage))
    .sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] || a.requestedAt.localeCompare(b.requestedAt));
}

/** Lab work list. Default: everything not yet authorised. */
export function getLabQueue(filter: { scope?: FacilityScope; stages?: OrderStage[] } = {}): ServiceRequest[] {
  assertCan("lab-orders", "view");
  return queue("laboratory", filter);
}

export function getImagingQueue(filter: { scope?: FacilityScope; stages?: OrderStage[] } = {}): ServiceRequest[] {
  assertCan("imaging", "view");
  return queue("imaging", filter);
}

// ─── Lab workflow ───────────────────────────────────────────────────────

/** Sample taken: label it with a barcode. */
export function collectSample(id: ID): ServiceRequest {
  const user = assertCan("lab-orders", "update");
  const request = loadRequest(id);
  assertFacilityAccess(user, request.facilityId, "This order");
  if (request.category !== "laboratory" || request.stage !== "ordered") throw new RuleError("A sample can only be collected for a new lab order.");
  const test = findLabTest(request.code.code)!;
  const count = listRecords("serviceRequests").filter((r) => r.specimen).length;
  const updated = updateRecord(
    "serviceRequests",
    id,
    { stage: "sample-collected", specimen: { type: test.specimen, barcode: `${facilityShortCode(request.facilityId)}${pad(90_000 + count, 7)}`, collectedAt: nowIso(), collectedBy: user.id } },
    user.id,
  );
  logAudit({ action: "status-change", resourceType: "ServiceRequest", resourceId: id, patientId: request.patientId, facilityId: request.facilityId, summary: `Sample collected for ${test.shortName}` });
  return updated;
}

/**
 * The sample cannot be used (haemolysed, clotted, wrong tube, unlabelled).
 * The order goes back to "ordered" so a new sample is taken; the reason is kept.
 */
export function rejectSample(id: ID, reason: string): ServiceRequest {
  const user = assertCan("lab-orders", "update");
  const request = loadRequest(id);
  assertFacilityAccess(user, request.facilityId, "This order");
  if (request.category !== "laboratory" || (request.stage !== "sample-collected" && request.stage !== "in-progress")) throw new RuleError("Only a collected sample can be rejected.");
  if (reason.trim().length < 3) throw new RuleError("Say why the sample was rejected.");
  const rejection = { reason: reason.trim(), at: nowIso(), by: user.id };
  const updated = updateRecord(
    "serviceRequests",
    id,
    { stage: "ordered", specimen: undefined, sampleRejections: [...(request.sampleRejections ?? []), rejection] },
    user.id,
  );
  logAudit({ action: "status-change", resourceType: "ServiceRequest", resourceId: id, patientId: request.patientId, facilityId: request.facilityId, reason, summary: `Sample rejected for ${request.code.display}` });
  return updated;
}

/**
 * Enter the results of a lab order: one value per result field (a panel
 * such as a full blood count has several). They are "preliminary" until
 * someone authorises them, so the doctor sees they are not final. Abnormal
 * flags are worked out from each field's reference range.
 */
export function enterLabResults(id: ID, values: ResultValues, comment?: string): { observations: Observation[]; report: DiagnosticReport } {
  const user = assertCan("lab-results", "create");
  const request = loadRequest(id);
  assertFacilityAccess(user, request.facilityId, "This order");
  if (request.category !== "laboratory") throw new RuleError("This is not a lab order.");
  if (request.stage !== "sample-collected" && request.stage !== "in-progress") throw new RuleError("Collect the sample before entering a result.");
  const test = findLabTest(request.code.code);
  if (!test) throw new NotFoundError("Lab test", request.code.code);
  assertResultValues(test, values);
  const saved = saveResultRecords(request, test, values, { status: "preliminary", performerId: user.id, effectiveAt: request.specimen?.collectedAt ?? nowIso(), comment });
  updateRecord("serviceRequests", id, { stage: "resulted" }, user.id);
  logAudit({ action: "create", resourceType: "DiagnosticReport", resourceId: saved.report.id, patientId: request.patientId, facilityId: request.facilityId, summary: `Entered ${test.shortName} result${saved.observations.length > 1 ? "s" : ""}${flagSummary(saved.observations)}` });
  return saved;
}

/** Shortcut for a test with one result. */
export function enterLabResult(id: ID, value: number | string, comment?: string): { observation: Observation; observations: Observation[]; report: DiagnosticReport } {
  const request = loadRequest(id);
  const test = findLabTest(request.code.code);
  if (!test) throw new NotFoundError("Lab test", request.code.code);
  const fields = resultFields(test);
  if (fields.length > 1) throw new RuleError(`${test.shortName} has ${fields.length} results. Enter each one.`);
  const saved = enterLabResults(id, { [fields[0].code]: value }, comment);
  return { observation: saved.observations[0], ...saved };
}

// ─── Imaging workflow ───────────────────────────────────────────────────

/**
 * The radiographer has done the scan and written the report. We create a
 * DICOM Study Instance UID ("2.25." + a big random number, which DICOM allows)
 * so a PACS can link its images later.
 */
export function recordImagingReport(id: ID, conclusion: string): DiagnosticReport {
  const user = assertCan("imaging", "update");
  const request = loadRequest(id);
  assertFacilityAccess(user, request.facilityId, "This order");
  if (request.category !== "imaging" || (request.stage !== "ordered" && request.stage !== "in-progress")) throw new RuleError("This imaging order is not waiting for a report.");
  // The report may be rich text: count only the words people can see
  if (richTextLength(conclusion) < 10) throw new RuleError("Write the findings and conclusion.");
  // Keep the UID given when the study was acquired; make one if it was reported straight away
  const imaging: ImagingStudyRef = { ...request.imaging!, studyInstanceUid: request.imaging?.studyInstanceUid ?? newStudyInstanceUid() };
  const report = insertRecord(
    "diagnosticReports",
    {
      resourceType: "DiagnosticReport",
      facilityId: request.facilityId,
      patientId: request.patientId,
      serviceRequestId: id,
      category: "imaging",
      code: request.code,
      reportStatus: "preliminary",
      resultObservationIds: [],
      conclusion,
      performerId: user.id,
      imaging,
    },
    user.id,
    "dr",
  );
  updateRecord("serviceRequests", id, { stage: "resulted", imaging }, user.id);
  logAudit({ action: "create", resourceType: "DiagnosticReport", resourceId: report.id, patientId: request.patientId, facilityId: request.facilityId, summary: `Reported ${request.code.display}` });
  return report;
}

// ─── Sign-off (both) ────────────────────────────────────────────────────

/** Which regulators' licences allow signing off each kind of result. */
const SIGN_OFF_REGULATORS: Record<"laboratory" | "imaging", Regulator[]> = {
  laboratory: ["MLSCN"],
  imaging: ["RRBN", "MDCN"],
};

/**
 * Why this person may not sign off this kind of result, or null if they may.
 * Fails closed: no licence on record, the wrong regulator, or an expired
 * licence all block sign-off (admins hold every permission but no lab licence).
 */
export function signOffBlockReason(user: Practitioner, category: "laboratory" | "imaging"): string | null {
  const allowed = SIGN_OFF_REGULATORS[category];
  const licence = user.licence;
  if (!licence) return `Signing off needs a current ${allowed.join(" or ")} licence, and none is on your staff record.`;
  if (!allowed.includes(licence.regulator)) return `Signing off needs a ${allowed.join(" or ")} licence; yours is ${licence.regulator}.`;
  if (licence.expiryDate < lagosDate()) return `Your ${licence.regulator} licence expired on ${licence.expiryDate}. Renew it before signing off results.`;
  return null;
}

/** Values the lab must phone through to the clinician before signing off. */
export const CRITICAL_FLAGS = ["LL", "HH"] as const;

export interface AuthoriseOptions {
  /** Required when a value is critical: who was phoned, and what was said */
  criticalCall?: { calledTo: string; note: string };
}

/**
 * Sign off a result: report and observations become "final" and the doctor
 * can act on it. Two safety rules:
 *  - the person signing must hold a current professional licence;
 *  - a critical value must first be phoned to the clinician, and that call recorded.
 */
export function authoriseResult(id: ID, options: AuthoriseOptions = {}): DiagnosticReport {
  const request = loadRequest(id);
  const user = assertCan(request.category === "imaging" ? "imaging" : "lab-results", "approve");
  assertFacilityAccess(user, request.facilityId, "This order");
  if (request.stage !== "resulted") throw new RuleError("Only entered results can be authorised.");
  const blocked = signOffBlockReason(user, request.category === "imaging" ? "imaging" : "laboratory");
  if (blocked) throw new RuleError(blocked);
  const report = activeOnly(listRecords("diagnosticReports")).find((r) => r.serviceRequestId === id);
  if (!report) throw new NotFoundError("Report for order", id);
  const observations = report.resultObservationIds.map((o) => findRecord("observations", o)).filter((o): o is Observation => !!o);
  const critical = observations.some((o) => o.interpretation === "LL" || o.interpretation === "HH");
  const call = options.criticalCall;
  if (critical && (!call || call.calledTo.trim().length < 3 || richTextLength(call.note) < 5)) {
    throw new RuleError("This result is critical. Phone the doctor, then record who you spoke to and what was said.");
  }
  const at = nowIso();
  for (const obs of observations) updateRecord("observations", obs.id, { observationStatus: "final" }, user.id);
  const updated = updateRecord(
    "diagnosticReports",
    report.id,
    { reportStatus: "final", authorisedBy: user.id, authorisedAt: at, criticalCall: critical && call ? { calledTo: call.calledTo.trim(), note: call.note.trim(), at, by: user.id } : undefined },
    user.id,
  );
  updateRecord("serviceRequests", id, { stage: "authorised" }, user.id);
  logAudit({
    action: "status-change", resourceType: "DiagnosticReport", resourceId: report.id, patientId: request.patientId, facilityId: request.facilityId,
    summary: `Authorised ${request.code.display}${critical ? " (critical value phoned to " + call!.calledTo.trim() + ")" : ""}`,
  });
  return updated;
}

/** Results and report for one order (for the result entry and review screens). */
export function getOrderDetail(id: ID): { request: ServiceRequest; report?: DiagnosticReport; observations: Observation[] } {
  const request = loadRequest(id);
  const user = assertCan(request.category === "imaging" ? "imaging" : "lab-orders", "view");
  assertFacilityAccess(user, request.facilityId, "This order");
  const report = activeOnly(listRecords("diagnosticReports")).find((r) => r.serviceRequestId === id);
  const observations = report ? report.resultObservationIds.map((o) => findRecord("observations", o)!).filter(Boolean) : [];
  return { request, report, observations };
}
