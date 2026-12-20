/**
 * Appointments and the outpatient queue.
 *
 * Booking → check-in (gives a queue number and opens an encounter, which
 * puts the consultation fee on the invoice) → triage → consultation.
 * Walk-ins get an appointment made on the spot so everyone is in one queue.
 */
import type { Appointment, AppointmentStatus, Encounter, EncounterClass, FacilityScope, ID, Patient, RequestPriority, Schedule, ServiceRequest } from "@/lib/types";
import { addMinutesIso, lagosDate, nowIso } from "@/lib/utils/time";
import { richTextLength, richTextToPlain } from "@/lib/utils/rich-text";
import { allowedFacilityIds, assertCan, assertFacilityAccess, assertPatientAccess, inFacilities, requireFacility, resolveScope } from "./access";
import { logAudit } from "./audit";
import { openEncounter } from "./encounters";
import { assertAlive, ensureMrnAt } from "./patients";
import { NotFoundError, RuleError } from "./errors";
import { activeOnly, findRecord, insertRecord, listRecords, updateRecord } from "./records";
import { bookAppointmentSchema, type BookAppointmentInput } from "./schemas";
import { assertCanPostTo, assertIsDoctorAt, assertMayAssignDoctor } from "./front-desk-rules";

export interface AppointmentFilter {
  scope?: FacilityScope;
  /** Lagos calendar date, "2026-12-06" */
  date?: string;
  practitionerId?: ID;
  patientId?: ID;
  status?: AppointmentStatus;
}

export function getAppointments(filter: AppointmentFilter = {}): Appointment[] {
  assertCan("appointments", "view");
  const ids = resolveScope(filter.scope);
  return activeOnly(listRecords("appointments"))
    .filter((a) => inFacilities(a.facilityId, ids))
    .filter((a) => !filter.date || lagosDate(a.start) === filter.date)
    .filter((a) => !filter.practitionerId || a.practitionerId === filter.practitionerId)
    .filter((a) => !filter.patientId || a.patientId === filter.patientId)
    .filter((a) => !filter.status || a.appointmentStatus === filter.status)
    .sort((a, b) => a.start.localeCompare(b.start));
}

export function getSchedules(filter: { scope?: FacilityScope; practitionerId?: ID } = {}): Schedule[] {
  assertCan("appointments", "view");
  const ids = resolveScope(filter.scope);
  return activeOnly(listRecords("schedules"))
    .filter((s) => ids.includes(s.facilityId))
    .filter((s) => !filter.practitionerId || s.practitionerId === filter.practitionerId);
}

/** The department must be a clinical department at this facility. */
function assertDepartmentAt(departmentId: ID, facilityId: ID): void {
  const department = findRecord("departments", departmentId);
  if (!department || department.facilityId !== facilityId || department.kind !== "clinical") throw new RuleError("Choose a clinical department at this facility.");
}

function loadPatient(id: ID): Patient {
  const patient = findRecord("patients", id);
  if (!patient) throw new NotFoundError("Patient", id);
  assertPatientAccess(patient);
  // Bookings, check-ins, walk-ins and referrals are refused once a death is recorded
  assertAlive(patient);
  return patient;
}

export function bookAppointment(input: BookAppointmentInput, facilityId?: ID): Appointment {
  const user = assertCan("appointments", "create");
  const facility = requireFacility(facilityId);
  const data = bookAppointmentSchema.parse(input);
  const patient = loadPatient(data.patientId);
  const end = addMinutesIso(data.start, data.minutes);
  if (data.start < nowIso()) throw new RuleError("Pick a time in the future.");
  const practitionerId = data.practitionerId || undefined;
  assertDepartmentAt(data.departmentId, facility);
  assertCanPostTo(user, data.departmentId);
  assertMayAssignDoctor(user, practitionerId);

  if (practitionerId) {
    assertIsDoctorAt(practitionerId, facility);
    // Same doctor already booked at an overlapping time?
    const clash = activeOnly(listRecords("appointments")).find(
      (a) => a.practitionerId === practitionerId && ["booked", "arrived", "checked-in"].includes(a.appointmentStatus) && a.start < end && data.start < a.end,
    );
    if (clash) throw new RuleError("The doctor already has an appointment at that time. Choose another slot.");
  }

  ensureMrnAt(patient.id, facility, user.id);
  const appointment = insertRecord(
    "appointments",
    { resourceType: "Appointment", facilityId: facility, patientId: data.patientId, practitionerId, departmentId: data.departmentId, start: data.start, end, appointmentStatus: "booked", reason: data.reason },
    user.id,
    "appt",
  );
  logAudit({ action: "create", resourceType: "Appointment", resourceId: appointment.id, patientId: patient.id, facilityId: facility, summary: `Booked appointment: ${data.reason}` });
  return appointment;
}

function setAppointmentStatus(id: ID, appointmentStatus: AppointmentStatus, reason?: string): Appointment {
  const user = assertCan("appointments", "update");
  const appt = findRecord("appointments", id);
  if (!appt) throw new NotFoundError("Appointment", id);
  if (appt.appointmentStatus !== "booked") throw new RuleError("Only booked appointments can be changed this way.");
  const updated = updateRecord("appointments", id, { appointmentStatus }, user.id);
  logAudit({ action: "status-change", resourceType: "Appointment", resourceId: id, patientId: appt.patientId, facilityId: appt.facilityId, reason, summary: `Appointment marked ${appointmentStatus}` });
  return updated;
}

export const cancelAppointment = (id: ID, reason: string) => setAppointmentStatus(id, "cancelled", reason);
export const markNoShow = (id: ID) => setAppointmentStatus(id, "noshow");

export function rescheduleAppointment(id: ID, start: string): Appointment {
  const user = assertCan("appointments", "update");
  const appt = findRecord("appointments", id);
  if (!appt) throw new NotFoundError("Appointment", id);
  if (appt.appointmentStatus !== "booked") throw new RuleError("Only booked appointments can be moved.");
  const minutes = (Date.parse(appt.end) - Date.parse(appt.start)) / 60_000;
  return updateRecord("appointments", id, { start, end: addMinutesIso(start, minutes) }, user.id);
}

/** Next queue number at this facility today. */
export function nextQueueNumber(facilityId: ID): number {
  const today = lagosDate();
  const used = listRecords("appointments").filter((a) => a.facilityId === facilityId && lagosDate(a.start) === today && a.queueNumber);
  return used.reduce((max, a) => Math.max(max, a.queueNumber!), 0) + 1;
}

/** Patient has arrived: queue number + new encounter + consultation fee. */
export function checkIn(appointmentId: ID, encounterClass: EncounterClass = "AMB"): { appointment: Appointment; encounter: Encounter } {
  const user = assertCan("queue", "create");
  const appt = findRecord("appointments", appointmentId);
  if (!appt) throw new NotFoundError("Appointment", appointmentId);
  if (appt.appointmentStatus !== "booked" && appt.appointmentStatus !== "arrived") throw new RuleError("This appointment has already been checked in or closed.");
  loadPatient(appt.patientId);
  // A departmental front desk only checks in patients for its own department
  assertCanPostTo(user, appt.departmentId);

  const encounter = openEncounter(
    { patientId: appt.patientId, practitionerId: appt.practitionerId, departmentId: appt.departmentId, class: encounterClass, reason: appt.reason, appointmentId, facilityId: appt.facilityId },
    user.id,
  );
  const appointment = updateRecord("appointments", appointmentId, { appointmentStatus: "checked-in", queueNumber: nextQueueNumber(appt.facilityId), encounterId: encounter.id }, user.id);
  return { appointment, encounter };
}

/**
 * A patient without a booking. Creates an appointment now and checks them in.
 * The patient waits for the nurses; the doctor is optional (front desk never sets one).
 */
export function walkIn(input: { patientId: ID; practitionerId?: ID; departmentId: ID; reason: string; emergency?: boolean }, facilityId?: ID) {
  const user = assertCan("queue", "create");
  const facility = requireFacility(facilityId);
  assertDepartmentAt(input.departmentId, facility);
  assertCanPostTo(user, input.departmentId);
  assertMayAssignDoctor(user, input.practitionerId);
  if (input.practitionerId) assertIsDoctorAt(input.practitionerId, facility);
  const patient = loadPatient(input.patientId);
  ensureMrnAt(patient.id, facility, user.id);
  const start = nowIso();
  const appt = insertRecord(
    "appointments",
    { resourceType: "Appointment", facilityId: facility, patientId: input.patientId, practitionerId: input.practitionerId, departmentId: input.departmentId, start, end: addMinutesIso(start, 15), appointmentStatus: "arrived", reason: input.reason },
    user.id,
    "appt",
  );
  return checkIn(appt.id, input.emergency ? "EMER" : "AMB");
}

/**
 * "My patients" for a doctor: visits assigned to them, plus visits in their
 * department that are still waiting for a doctor (so they can pick them up).
 */
function isMineOrUnclaimed(encounter: Encounter, practitionerId: ID): boolean {
  if (encounter.practitionerId) return encounter.practitionerId === practitionerId;
  return findRecord("practitioners", practitionerId)?.departmentId === encounter.departmentId;
}

/**
 * Refer a patient to another department in the same facility (for example,
 * from general outpatient to obstetrics and gynaecology).
 *
 * The patient joins that department's queue today, waiting for its nurses,
 * with no doctor yet (the department assigns one). A referral record and a
 * letter are saved, and the department's consultation fee goes on the bill.
 * The referring visit stays open until its doctor finishes it.
 * "Immediately (stat)" referrals go to the top of the queue.
 */
export function referToDepartment(
  encounterId: ID,
  departmentId: ID,
  reason: string,
  letter: string,
  priority: RequestPriority = "routine",
): { request: ServiceRequest; appointment: Appointment; encounter: Encounter } {
  const user = assertCan("encounters", "update");
  const from = findRecord("encounters", encounterId);
  if (!from) throw new NotFoundError("Encounter", encounterId);
  // Only staff working at this visit's facility can refer from it
  assertFacilityAccess(user, from.facilityId, "This visit");
  const patient = loadPatient(from.patientId);
  if (from.encounterStatus === "finished" || from.encounterStatus === "cancelled") throw new RuleError("This visit is already closed.");
  assertDepartmentAt(departmentId, from.facilityId);
  if (departmentId === from.departmentId) throw new RuleError("Choose a different department to refer to.");
  // The reason may be rich text: count only the words people can see
  if (richTextLength(reason) < 5) throw new RuleError("Give the reason for referral.");
  // Queue lists and audit messages show one line of plain text
  const plainReason = richTextToPlain(reason).replace(/\s+/g, " ").trim();
  const fromName = findRecord("departments", from.departmentId)?.name ?? "another department";
  const toName = findRecord("departments", departmentId)!.name;

  const request = insertRecord(
    "serviceRequests",
    {
      resourceType: "ServiceRequest",
      facilityId: from.facilityId,
      patientId: patient.id,
      encounterId,
      category: "referral",
      code: { system: "LOCAL", code: "REFER-DEPT", display: `Referral to ${toName}` },
      priority,
      stage: "authorised",
      requesterId: user.id,
      requestedAt: nowIso(),
      clinicalNote: reason.trim(),
      targetDepartmentId: departmentId,
    },
    user.id,
    "sr",
  );
  insertRecord(
    "documents",
    { resourceType: "DocumentReference", facilityId: from.facilityId, patientId: patient.id, encounterId, title: `Referral letter to ${toName}`, kind: "referral-letter", body: letter, serviceRequestId: request.id },
    user.id,
    "doc",
  );

  // Straight into the department's queue, like a walk-in
  const start = nowIso();
  const booked = insertRecord(
    "appointments",
    { resourceType: "Appointment", facilityId: from.facilityId, patientId: patient.id, departmentId, start, end: addMinutesIso(start, 15), appointmentStatus: "arrived", reason: `Referred from ${fromName}: ${plainReason}` },
    user.id,
    "appt",
  );
  const encounter = openEncounter(
    { patientId: patient.id, departmentId, class: priority === "stat" ? "EMER" : "AMB", reason: booked.reason, appointmentId: booked.id, facilityId: from.facilityId },
    user.id,
  );
  const appointment = updateRecord("appointments", booked.id, { appointmentStatus: "checked-in", queueNumber: nextQueueNumber(from.facilityId), encounterId: encounter.id }, user.id);
  updateRecord("serviceRequests", request.id, { targetEncounterId: encounter.id }, user.id);
  logAudit({ action: "create", resourceType: "ServiceRequest", resourceId: request.id, patientId: patient.id, facilityId: from.facilityId, summary: `Referred to ${toName}: ${plainReason}` });
  return { request, appointment, encounter };
}

/** Other clinical departments at this facility a visit can be referred to. */
export function getDepartmentReferralTargets(encounterId: ID): { id: ID; name: string }[] {
  const user = assertCan("encounters", "view");
  const from = findRecord("encounters", encounterId);
  if (!from || !allowedFacilityIds(user).includes(from.facilityId)) return [];
  return activeOnly(listRecords("departments"))
    .filter((d) => d.facilityId === from.facilityId && d.kind === "clinical" && d.id !== from.departmentId)
    .map((d) => ({ id: d.id, name: d.name }));
}

export interface QueueEntry {
  appointment: Appointment;
  encounter: Encounter;
  patient: Patient;
  /** Minutes since check-in */
  waitingMinutes: number;
}

/**
 * Today's outpatient queue: checked-in patients whose visit is still open.
 * Emergencies first, then by queue number.
 */
export function getQueue(filter: { scope?: FacilityScope; practitionerId?: ID } = {}): QueueEntry[] {
  assertCan("queue", "view");
  const ids = resolveScope(filter.scope);
  const today = lagosDate();
  const now = Date.now();
  const entries: QueueEntry[] = [];
  for (const appointment of activeOnly(listRecords("appointments"))) {
    if (!ids.includes(appointment.facilityId) || lagosDate(appointment.start) !== today || !appointment.encounterId) continue;
    const encounter = findRecord("encounters", appointment.encounterId);
    if (filter.practitionerId && encounter && !isMineOrUnclaimed(encounter, filter.practitionerId)) continue;
    if (!encounter || encounter.recordStatus !== "active" || encounter.class === "IMP") continue;
    if (encounter.encounterStatus === "finished" || encounter.encounterStatus === "cancelled") continue;
    entries.push({
      appointment,
      encounter,
      patient: findRecord("patients", appointment.patientId)!,
      waitingMinutes: Math.max(0, Math.round((now - Date.parse(encounter.periodStart)) / 60_000)),
    });
  }
  return entries.sort(
    (a, b) => Number(b.encounter.class === "EMER") - Number(a.encounter.class === "EMER") || (a.appointment.queueNumber ?? 0) - (b.appointment.queueNumber ?? 0),
  );
}
