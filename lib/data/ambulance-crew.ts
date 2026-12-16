/**
 * The ambulance crew's side of a trip: move it along (on scene, on the way,
 * arrived), record vital signs and care, and hand the patient over to the
 * emergency department. The handover puts the patient straight into the
 * emergency queue with the crew's vitals and notes, and the ambulance fee
 * goes on the bill.
 */
import type { AmbulanceTrip, CrewVitals, ID, Practitioner, PrehospitalEntry, TripStatus } from "@/lib/types";
import type { VitalSignKey } from "@/lib/codes/loinc";
import { can } from "@/lib/permissions";
import { addMinutesIso, formatTime, nowIso } from "@/lib/utils/time";
import { richTextLength, richTextToPlain } from "@/lib/utils/rich-text";
import { assertCan, assertFacilityAccess } from "./access";
import { loadTrip, withStatus } from "./ambulance";
import { careNoteSchema, crewVitalsSchema, handoverSchema, type CrewVitalsInput } from "./ambulance-schemas";
import { nextQueueNumber } from "./appointments";
import { logAudit } from "./audit";
import { postCharge } from "./billing";
import { saveVitalSigns } from "./clinical";
import { openEncounter } from "./encounters";
import { NotFoundError, PermissionError, RuleError } from "./errors";
import { ensureMrnAt, registerEmergencyPatient } from "./patients";
import { activeOnly, findRecord, insertRecord, listRecords, updateRecord } from "./records";
import { staffName } from "./staff";

/** The next step for each status, and its button label. */
export const NEXT_STEP: Partial<Record<TripStatus, { status: TripStatus; label: string }>> = {
  dispatched: { status: "on-scene", label: "Arrived at the scene" },
  "on-scene": { status: "transporting", label: "Patient on board, going to hospital" },
  transporting: { status: "arrived", label: "Arrived at hospital" },
};

/** Crew on this trip, or the dispatcher (who can also update a trip by radio). */
function assertCrewOrDispatcher(user: Practitioner, trip: AmbulanceTrip): void {
  assertFacilityAccess(user, trip.facilityId, "This trip");
  const onCrew = trip.crew.some((c) => c.practitionerId === user.id);
  if (!onCrew && !can(user.role, "ambulance", "create")) throw new PermissionError("Only the crew on this trip or the dispatcher can update it.");
}

/** Clinical crew (paramedic or EMT) on this trip. */
function assertClinicalCrew(user: Practitioner, trip: AmbulanceTrip): void {
  assertFacilityAccess(user, trip.facilityId, "This trip");
  const place = trip.crew.find((c) => c.practitionerId === user.id);
  if (!place || place.role === "driver") throw new PermissionError("Only the paramedic or EMT on this trip can do this.");
}

/** Move the trip on one step: on scene → on the way → arrived. */
export function advanceTrip(tripId: ID): AmbulanceTrip {
  const user = assertCan("ambulance", "update");
  const trip = loadTrip(tripId);
  assertCrewOrDispatcher(user, trip);
  const next = NEXT_STEP[trip.tripStatus];
  if (!next) throw new RuleError("This trip cannot move on from here.");
  const updated = updateRecord("ambulanceTrips", trip.id, withStatus(trip, next.status, user.id), user.id);
  logAudit({ action: "update", resourceType: "AmbulanceTrip", resourceId: trip.id, patientId: trip.patientId, facilityId: trip.facilityId, summary: `${trip.reference}: ${next.label.toLowerCase()}` });
  return updated;
}

/** Treated at the scene, refused to come, or dead at the scene: nobody is taken to hospital. */
export function closeWithoutTransport(tripId: ID, reason: string): AmbulanceTrip {
  const user = assertCan("ambulance", "approve");
  const trip = loadTrip(tripId);
  assertClinicalCrew(user, trip);
  if (trip.tripStatus !== "on-scene") throw new RuleError("Only a trip at the scene can be closed without taking the patient.");
  if (richTextLength(reason) < 10) throw new RuleError("Say what happened (at least 10 characters).");
  if (trip.ambulanceId) updateRecord("ambulances", trip.ambulanceId, { ambulanceStatus: "available" }, user.id);
  const updated = updateRecord("ambulanceTrips", trip.id, { ...withStatus(trip, "no-transport", user.id), outcomeReason: reason.trim() }, user.id);
  logAudit({ action: "status-change", resourceType: "AmbulanceTrip", resourceId: trip.id, patientId: trip.patientId, facilityId: trip.facilityId, summary: `${trip.reference} closed at the scene: ${richTextToPlain(reason)}` });
  return updated;
}

function addEntry(trip: AmbulanceTrip, entry: PrehospitalEntry, actorId: ID): AmbulanceTrip {
  if (!["on-scene", "transporting", "arrived"].includes(trip.tripStatus)) throw new RuleError("Care can be recorded from arrival at the scene until handover.");
  return updateRecord("ambulanceTrips", trip.id, { care: [...trip.care, entry] }, actorId);
}

/** Vital signs taken on the way. */
export function recordCrewVitals(tripId: ID, input: CrewVitalsInput): AmbulanceTrip {
  const user = assertCan("prehospital-care", "create");
  const trip = loadTrip(tripId);
  assertClinicalCrew(user, trip);
  const vitals = crewVitalsSchema.parse(input) as CrewVitals;
  const parts = [
    vitals.systolic && vitals.diastolic ? `BP ${vitals.systolic}/${vitals.diastolic}` : undefined,
    vitals.heartRate ? `pulse ${vitals.heartRate}` : undefined,
    vitals.respiratoryRate ? `RR ${vitals.respiratoryRate}` : undefined,
    vitals.spo2 ? `SpO2 ${vitals.spo2}%` : undefined,
    vitals.temperature ? `temp ${vitals.temperature}°C` : undefined,
    vitals.gcs ? `GCS ${vitals.gcs}/15` : undefined,
  ].filter(Boolean);
  const updated = addEntry(trip, { at: nowIso(), by: user.id, kind: "vitals", text: parts.join(", "), vitals }, user.id);
  logAudit({ action: "create", resourceType: "AmbulanceTrip", resourceId: trip.id, patientId: trip.patientId, facilityId: trip.facilityId, summary: `Vitals recorded in the ambulance (${trip.reference})` });
  return updated;
}

/** First aid or a procedure (EMT or paramedic), or a medicine given (paramedics only). */
export function addCareNote(tripId: ID, input: { kind: "treatment" | "medicine"; text: string }): AmbulanceTrip {
  const data = careNoteSchema.parse(input);
  const user = assertCan("prehospital-care", data.kind === "medicine" ? "approve" : "create");
  const trip = loadTrip(tripId);
  assertClinicalCrew(user, trip);
  const updated = addEntry(trip, { at: nowIso(), by: user.id, kind: data.kind, text: data.text }, user.id);
  logAudit({ action: "create", resourceType: "AmbulanceTrip", resourceId: trip.id, patientId: trip.patientId, facilityId: trip.facilityId, summary: `${data.kind === "medicine" ? "Medicine given" : "Care given"} in the ambulance (${trip.reference})` });
  return updated;
}

/** The emergency department at this facility; a clinic without one uses its general outpatients. */
function emergencyDepartmentAt(facilityId: ID): ID {
  const departments = activeOnly(listRecords("departments")).filter((d) => d.facilityId === facilityId && d.kind === "clinical");
  const target = departments.find((d) => d.code === "EMER") ?? departments.find((d) => d.code === "GOPD");
  if (!target) throw new RuleError("This facility has no emergency or outpatient department to hand over to.");
  return target.id;
}

/** Crew vitals in the LOINC keys the ward uses (GCS stays in the handover note). */
function toVitalSigns(v: CrewVitals): Partial<Record<VitalSignKey, number>> {
  const { gcs: _gcs, ...rest } = v;
  void _gcs;
  return rest;
}

/**
 * Hand the patient over at the emergency department. Links the known patient
 * (or registers them from what the crew know), opens an emergency visit in the
 * queue with the crew's vital signs, saves the handover note, adds the
 * ambulance fee to the bill, and frees the ambulance.
 */
export function handOverPatient(tripId: ID, input: { patientId?: string; summary: string }) {
  const user = assertCan("ambulance", "approve");
  const trip = loadTrip(tripId);
  assertClinicalCrew(user, trip);
  if (trip.tripStatus !== "arrived") throw new RuleError("Hand over once the ambulance has arrived at the hospital.");
  const data = handoverSchema.parse(input);
  const facilityId = trip.facilityId;
  const amb = trip.ambulanceId ? findRecord("ambulances", trip.ambulanceId) : undefined;

  // 1. The patient: chosen now, given at the call, or registered from what the crew know
  const knownId = data.patientId || trip.patientId;
  if (knownId && !findRecord("patients", knownId)) throw new NotFoundError("Patient", knownId);
  const patient = knownId
    ? ensureMrnAt(knownId, facilityId, user.id)
    : registerEmergencyPatient({ name: trip.casualty.name, gender: trip.casualty.gender, approxAge: trip.casualty.approxAge, phone: trip.callerPhone, address: trip.address }, facilityId, user.id);

  // 2. Straight into the emergency queue, waiting for the emergency team
  const departmentId = emergencyDepartmentAt(facilityId);
  // The visit reason is one line of plain text, so drop any formatting from the call
  const reason = `Brought in by ambulance (${amb?.callSign ?? trip.reference}): ${richTextToPlain(trip.complaint)}`;
  const start = nowIso();
  const booked = insertRecord(
    "appointments",
    { resourceType: "Appointment", facilityId, patientId: patient.id, departmentId, start, end: addMinutesIso(start, 15), appointmentStatus: "arrived", reason },
    user.id,
    "appt",
  );
  const encounter = openEncounter({ patientId: patient.id, departmentId, class: "EMER", reason, appointmentId: booked.id, facilityId }, user.id);
  updateRecord("appointments", booked.id, { appointmentStatus: "checked-in", queueNumber: nextQueueNumber(facilityId), encounterId: encounter.id }, user.id);

  // 3. The crew's last full set of vitals becomes the visit's first vital signs
  const lastVitals = [...trip.care].reverse().find((e) => e.kind === "vitals" && e.vitals);
  if (lastVitals?.vitals) saveVitalSigns(encounter, toVitalSigns(lastVitals.vitals), lastVitals.by, lastVitals.at);

  // 4. The handover note, with the whole care record
  const crewLine = trip.crew.map((c) => `${staffName(findRecord("practitioners", c.practitionerId) ?? { name: { given: "Crew", family: "" } })} (${c.role})`).join(", ");
  const careLines = trip.care.map((e) => `${formatTime(e.at)} ${e.kind === "medicine" ? "Medicine" : e.kind === "vitals" ? "Vitals" : "Care"}: ${e.text}`);
  insertRecord(
    "documents",
    {
      resourceType: "DocumentReference",
      facilityId,
      patientId: patient.id,
      encounterId: encounter.id,
      title: `Ambulance handover ${trip.reference}`,
      kind: "ambulance-handover",
      // The document body is plain lines of text, so formatted parts are turned into plain text
      body: [`Call: ${richTextToPlain(trip.complaint)}`, `Scene: ${trip.address}`, `Crew: ${crewLine}`, "", ...careLines, "", `Handover: ${richTextToPlain(data.summary)}`].join("\n"),
    },
    user.id,
    "doc",
  );

  // 5. The ambulance fee, then free the ambulance
  const fee = amb?.type === "ALS" ? { code: "AMB-ALS", description: "Ambulance, advanced life support (paramedic crew)" } : { code: "AMB-BLS", description: "Ambulance, basic life support" };
  postCharge({ patientId: patient.id, facilityId, encounterId: encounter.id, category: "ambulance", ...fee, sourceType: "AmbulanceTrip", sourceId: trip.id }, user.id);
  if (amb) updateRecord("ambulances", amb.id, { ambulanceStatus: "available" }, user.id);
  const at = nowIso();
  const updated = updateRecord(
    "ambulanceTrips",
    trip.id,
    { ...withStatus(trip, "handed-over", user.id, at), patientId: patient.id, handover: { at, by: user.id, encounterId: encounter.id, summary: data.summary } },
    user.id,
  );
  logAudit({ action: "create", resourceType: "AmbulanceTrip", resourceId: trip.id, patientId: patient.id, facilityId, summary: `Handed over to the emergency department (${trip.reference})` });
  return { trip: updated, encounter, patient };
}
