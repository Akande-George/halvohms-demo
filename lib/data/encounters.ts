/**
 * Encounters (FHIR Encounter): one visit or admission.
 * Flow: arrived → triaged → in-progress (doctor) → finished.
 * Opening an encounter puts the consultation fee on the patient's invoice.
 */
import type { Encounter, EncounterClass, EncounterStatus, FacilityScope, ID, ServiceRequest, SoapNote } from "@/lib/types";
import { nowIso } from "@/lib/utils/time";
import { richTextLength, richTextToPlain } from "@/lib/utils/rich-text";
import { allowedFacilityIds, assertCan, assertPatientAccess, hasActiveBreakGlass, inFacilities, requireFacility, resolveScope } from "./access";
import { logAudit } from "./audit";
import { postCharge } from "./billing";
import { NotFoundError, PermissionError, RuleError } from "./errors";
import { activeOnly, findRecord, insertRecord, listRecords, updateRecord } from "./records";
import { assertAlive, ensureMrnAt } from "./patients";
import { soapSchema } from "./schemas";
import { assertIsDoctorAt, assertMayAssignDoctor } from "./front-desk-rules";

/** Load an encounter and check the user may see its patient. */
export function loadEncounter(id: ID): Encounter {
  const encounter = findRecord("encounters", id);
  if (!encounter) throw new NotFoundError("Encounter", id);
  const patient = findRecord("patients", encounter.patientId);
  if (patient) assertPatientAccess(patient);
  return encounter;
}

export function getEncounter(id: ID): Encounter {
  const user = assertCan("encounters", "view");
  const encounter = loadEncounter(id);
  // Facility scope: a visit at another branch only opens with break-glass for that patient
  if (!allowedFacilityIds(user).includes(encounter.facilityId) && !hasActiveBreakGlass(user.id, encounter.patientId)) {
    throw new PermissionError("This visit is at a facility you are not assigned to.");
  }
  logAudit({ action: "read", resourceType: "Encounter", resourceId: id, patientId: encounter.patientId, facilityId: encounter.facilityId, summary: `Opened encounter: ${encounter.reason}` });
  return encounter;
}

export function getEncounters(filter: { scope?: FacilityScope; patientId?: ID; status?: EncounterStatus; class?: EncounterClass } = {}): Encounter[] {
  assertCan("encounters", "view");
  const ids = resolveScope(filter.scope);
  return activeOnly(listRecords("encounters"))
    .filter((e) => inFacilities(e.facilityId, ids))
    .filter((e) => !filter.patientId || e.patientId === filter.patientId)
    .filter((e) => !filter.status || e.encounterStatus === filter.status)
    .filter((e) => !filter.class || e.class === filter.class)
    .sort((a, b) => b.periodStart.localeCompare(a.periodStart));
}

export interface OpenEncounterInput {
  patientId: ID;
  /** Empty when the front desk posts the patient: a nurse or doctor assigns one later */
  practitionerId?: ID;
  departmentId: ID;
  class: EncounterClass;
  reason: string;
  appointmentId?: ID;
  facilityId: ID;
}

/** Fee code for the visit: emergency, specialist or general. */
function consultationFee(input: OpenEncounterInput): { code: string; description: string } {
  if (input.class === "EMER") return { code: "CONS-EMER", description: "Emergency consultation" };
  const practitioner = input.practitionerId ? findRecord("practitioners", input.practitionerId) : undefined;
  if (practitioner?.role === "specialist") return { code: "CONS-SPEC", description: "Specialist consultation" };
  return { code: "CONS-GP", description: "General outpatient consultation" };
}

/**
 * Create the encounter and post the consultation fee.
 * No permission check: callers (check-in, walk-in, createEncounter) do that.
 */
export function openEncounter(input: OpenEncounterInput, actorId: ID): Encounter {
  const patient = findRecord("patients", input.patientId);
  if (patient) assertAlive(patient);
  const coverage = activeOnly(listRecords("coverages")).find((c) => c.patientId === input.patientId && c.coverageStatus === "active");
  const encounter = insertRecord(
    "encounters",
    {
      resourceType: "Encounter",
      facilityId: input.facilityId,
      patientId: input.patientId,
      practitionerId: input.practitionerId,
      departmentId: input.departmentId,
      class: input.class,
      encounterStatus: "arrived",
      periodStart: nowIso(),
      reason: input.reason,
      appointmentId: input.appointmentId,
      coverageId: coverage?.id,
    },
    actorId,
    "enc",
  );
  const fee = consultationFee(input);
  postCharge({ patientId: input.patientId, facilityId: input.facilityId, encounterId: encounter.id, category: "consultation", ...fee, sourceType: "Encounter", sourceId: encounter.id }, actorId);
  logAudit({ action: "create", resourceType: "Encounter", resourceId: encounter.id, patientId: input.patientId, facilityId: input.facilityId, summary: `Opened ${input.class === "EMER" ? "emergency" : "outpatient"} visit: ${input.reason}` });
  return encounter;
}

/** A clinician opens an encounter directly (e.g. an emergency). */
export function createEncounter(input: Omit<OpenEncounterInput, "facilityId"> & { facilityId?: ID }): Encounter {
  const user = assertCan("encounters", "create");
  const facilityId = requireFacility(input.facilityId);
  const patient = findRecord("patients", input.patientId);
  if (!patient) throw new NotFoundError("Patient", input.patientId);
  assertPatientAccess(patient);
  return openEncounter({ ...input, facilityId }, user.id);
}

function setStatus(id: ID, encounterStatus: EncounterStatus, extra: Partial<Encounter> = {}): Encounter {
  const user = assertCan("encounters", "update");
  const encounter = loadEncounter(id);
  if (encounter.encounterStatus === "finished" || encounter.encounterStatus === "cancelled") throw new RuleError("This encounter is already closed.");
  const updated = updateRecord("encounters", id, { encounterStatus, ...extra }, user.id);
  logAudit({ action: "status-change", resourceType: "Encounter", resourceId: id, patientId: encounter.patientId, facilityId: encounter.facilityId, summary: `Encounter marked ${encounterStatus}` });
  return updated;
}

/** Nurse has taken vitals (record them with recordVitals first). */
export function markTriaged(id: ID): Encounter {
  return setStatus(id, "triaged");
}

/**
 * A nurse (usually at triage) or a doctor picks the doctor who will see the
 * patient. Front desk cannot do this. The booking is updated to match.
 */
export function assignDoctor(id: ID, practitionerId: ID): Encounter {
  const user = assertCan("encounters", "update");
  assertMayAssignDoctor(user, practitionerId);
  const encounter = loadEncounter(id);
  if (encounter.encounterStatus === "finished" || encounter.encounterStatus === "cancelled") throw new RuleError("This encounter is already closed.");
  assertIsDoctorAt(practitionerId, encounter.facilityId);
  const updated = updateRecord("encounters", id, { practitionerId }, user.id);
  if (encounter.appointmentId) updateRecord("appointments", encounter.appointmentId, { practitionerId }, user.id);
  const doctor = findRecord("practitioners", practitionerId)!;
  logAudit({ action: "update", resourceType: "Encounter", resourceId: id, patientId: encounter.patientId, facilityId: encounter.facilityId, summary: `Assigned to ${doctor.name.prefix ?? ""} ${doctor.name.given} ${doctor.name.family}`.replace("  ", " ") });
  return updated;
}

/** The doctor calls the patient in. The doctor becomes the encounter's practitioner. */
export function startConsultation(id: ID): Encounter {
  const user = assertCan("clinical-notes", "update");
  const encounter = loadEncounter(id);
  const practitionerId = user.role === "doctor" || user.role === "specialist" ? user.id : encounter.practitionerId;
  const updated = setStatus(id, "in-progress", { practitionerId });
  // Keep the booking in step when a doctor picks up a patient nobody was assigned to
  if (encounter.appointmentId && practitionerId) updateRecord("appointments", encounter.appointmentId, { practitionerId }, user.id);
  return updated;
}

export function saveSoapNote(id: ID, soap: SoapNote): Encounter {
  const user = assertCan("clinical-notes", "update");
  const data = soapSchema.parse(soap);
  const encounter = loadEncounter(id);
  if (encounter.encounterStatus === "finished") throw new RuleError("This encounter is closed. Add an addendum instead.");
  const updated = updateRecord("encounters", id, { soap: data }, user.id);
  logAudit({ action: "update", resourceType: "Encounter", resourceId: id, patientId: encounter.patientId, facilityId: encounter.facilityId, summary: "Saved SOAP note" });
  return updated;
}

/** End the visit. The appointment (if any) becomes fulfilled. */
export function finishEncounter(id: ID): Encounter {
  const encounter = loadEncounter(id);
  if (encounter.class === "IMP" && !encounter.hospitalisation?.dischargedAt) throw new RuleError("Discharge the patient before closing an admission.");
  const updated = setStatus(id, "finished", { periodEnd: nowIso() });
  if (encounter.appointmentId) updateRecord("appointments", encounter.appointmentId, { appointmentStatus: "fulfilled" }, updated.updatedBy);
  return updated;
}

export function cancelEncounter(id: ID, reason: string): Encounter {
  const encounter = loadEncounter(id);
  const updated = setStatus(id, "cancelled", { periodEnd: nowIso() });
  if (encounter.appointmentId) updateRecord("appointments", encounter.appointmentId, { appointmentStatus: "cancelled" }, updated.updatedBy);
  logAudit({ action: "status-change", resourceType: "Encounter", resourceId: id, patientId: encounter.patientId, reason, summary: "Encounter cancelled" });
  return updated;
}

// ─── Referral to another facility ───────────────────────────────────────

/**
 * Refer the patient to another facility in the group. Creates a referral
 * request, a referral letter, and gives the patient an MRN at the target
 * facility (same MPI id), so they show up in its patient list straight away.
 */
export function referPatient(encounterId: ID, targetFacilityId: ID, reason: string, letter: string, priority: ServiceRequest["priority"] = "routine"): ServiceRequest {
  const user = assertCan("encounters", "update");
  const encounter = loadEncounter(encounterId);
  if (targetFacilityId === encounter.facilityId) throw new RuleError("Choose a different facility to refer to.");
  const target = findRecord("facilities", targetFacilityId);
  if (!target) throw new NotFoundError("Facility", targetFacilityId);
  // The reason may be rich text: count only the words people can see
  if (richTextLength(reason) < 5) throw new RuleError("Give the reason for referral.");

  const request = insertRecord(
    "serviceRequests",
    {
      resourceType: "ServiceRequest",
      facilityId: encounter.facilityId,
      patientId: encounter.patientId,
      encounterId,
      category: "referral",
      code: { system: "LOCAL", code: "REFER", display: `Referral to ${target.name}` },
      priority,
      stage: "ordered",
      requesterId: user.id,
      requestedAt: nowIso(),
      clinicalNote: reason,
      targetFacilityId,
    },
    user.id,
    "sr",
  );
  insertRecord(
    "documents",
    { resourceType: "DocumentReference", facilityId: encounter.facilityId, patientId: encounter.patientId, encounterId, title: `Referral letter to ${target.name}`, kind: "referral-letter", body: letter, serviceRequestId: request.id },
    user.id,
    "doc",
  );

  // Make sure the patient has a record number at the receiving facility
  ensureMrnAt(encounter.patientId, targetFacilityId, user.id);
  logAudit({ action: "create", resourceType: "ServiceRequest", resourceId: request.id, patientId: encounter.patientId, facilityId: encounter.facilityId, summary: `Referred to ${target.name}: ${richTextToPlain(reason)}` });
  return request;
}

/** Referrals sent to the facilities in scope that have not been seen yet. */
export function getIncomingReferrals(scope?: FacilityScope): ServiceRequest[] {
  assertCan("appointments", "view");
  const ids = resolveScope(scope);
  return activeOnly(listRecords("serviceRequests"))
    .filter((r) => r.category === "referral" && r.targetFacilityId && ids.includes(r.targetFacilityId) && r.stage === "ordered")
    .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
}

/** The receiving facility has booked or seen the referred patient. */
export function acceptReferral(referralId: ID): ServiceRequest {
  const user = assertCan("appointments", "update");
  const referral = findRecord("serviceRequests", referralId);
  if (!referral || referral.category !== "referral") throw new NotFoundError("Referral", referralId);
  return updateRecord("serviceRequests", referralId, { stage: "authorised" }, user.id);
}
