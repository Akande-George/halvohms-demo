/**
 * Ambulance dispatch: the dispatcher logs an emergency call, sends a free
 * ambulance with a crew, and can cancel a call or take an ambulance off the
 * road. The crew's side (trip status, care on the way, handover) is in
 * ambulance-crew.ts; the screens' read views are in ambulance-board.ts.
 */
import type { Ambulance, AmbulanceTrip, CrewRole, ID, Practitioner, RoleId, TripStatus } from "@/lib/types";
import { nowIso } from "@/lib/utils/time";
import { richTextLength, richTextToPlain } from "@/lib/utils/rich-text";
import { assertCan, assertFacilityAccess, requireFacility } from "./access";
import { ambulanceCallSchema, type AmbulanceCallInput } from "./ambulance-schemas";
import { logAudit } from "./audit";
import { NotFoundError, RuleError } from "./errors";
import { activeOnly, findRecord, insertRecord, listRecords, updateRecord } from "./records";
import { staffName } from "./staff";

/** A trip that has an ambulance on the road. */
export const ACTIVE_TRIP: TripStatus[] = ["dispatched", "on-scene", "transporting", "arrived"];
/** Shown on the live board: waiting for an ambulance, or on the road. */
export const LIVE_TRIP: TripStatus[] = ["awaiting-dispatch", ...ACTIVE_TRIP];

/** Which crew place a staff role can fill. */
export const CREW_ROLE_OF: Partial<Record<RoleId, CrewRole>> = { paramedic: "paramedic", emt: "emt", "ambulance-driver": "driver" };

export function loadTrip(id: ID): AmbulanceTrip {
  const trip = findRecord("ambulanceTrips", id);
  if (!trip || trip.recordStatus !== "active") throw new NotFoundError("Ambulance trip", id);
  return trip;
}

function loadAmbulance(id: ID): Ambulance {
  const amb = findRecord("ambulances", id);
  if (!amb || amb.recordStatus !== "active") throw new NotFoundError("Ambulance", id);
  return amb;
}

/** The live trip this staff member is crewing, if any. */
export function activeTripOf(practitionerId: ID): AmbulanceTrip | undefined {
  return activeOnly(listRecords("ambulanceTrips")).find((t) => ACTIVE_TRIP.includes(t.tripStatus) && t.crew.some((c) => c.practitionerId === practitionerId));
}

/** Add a status change to the trip's timeline. */
export function withStatus(trip: AmbulanceTrip, status: TripStatus, by: ID, at = nowIso()): Pick<AmbulanceTrip, "tripStatus" | "timeline"> {
  return { tripStatus: status, timeline: [...trip.timeline, { status, at, by }] };
}

/** "AMB-ILR-0004": facility short code and a running number. */
function nextReference(facilityId: ID): string {
  const code = findRecord("facilities", facilityId)?.code.split("-").pop() ?? "FAC";
  const count = listRecords("ambulanceTrips").filter((t) => t.facilityId === facilityId).length;
  return `AMB-${code}-${String(count + 1).padStart(4, "0")}`;
}

/** Log an emergency call at the facility in the switcher. It waits for an ambulance. */
export function logAmbulanceCall(input: AmbulanceCallInput, facilityId?: ID): AmbulanceTrip {
  const user = assertCan("ambulance", "create");
  const facility = requireFacility(facilityId);
  const data = ambulanceCallSchema.parse(input);
  if (data.patientId && !findRecord("patients", data.patientId)) throw new NotFoundError("Patient", data.patientId);
  const at = nowIso();
  const trip = insertRecord(
    "ambulanceTrips",
    {
      resourceType: "AmbulanceTrip",
      facilityId: facility,
      reference: nextReference(facility),
      source: data.source,
      callerName: data.callerName,
      callerPhone: data.callerPhone,
      address: data.address,
      landmark: data.landmark || undefined,
      complaint: data.complaint,
      priority: data.priority,
      patientId: data.patientId || undefined,
      casualty: { name: data.casualtyName || undefined, gender: data.casualtyGender, approxAge: data.casualtyAge },
      crew: [],
      tripStatus: "awaiting-dispatch",
      timeline: [{ status: "awaiting-dispatch", at, by: user.id }],
      care: [],
    },
    user.id,
    "amb",
  );
  logAudit({ action: "create", resourceType: "AmbulanceTrip", resourceId: trip.id, patientId: trip.patientId, facilityId: facility, summary: `Emergency call logged (${trip.priority}): ${richTextToPlain(trip.complaint)}` }); // audit lines are plain text
  return trip;
}

/**
 * Send an ambulance. Rules: the ambulance is free and at this facility; the
 * crew work here, are not on another trip, and include a driver and at least
 * one paramedic or EMT. A red (life-threatening) call needs a paramedic and an
 * advanced (ALS) ambulance.
 */
export function dispatchAmbulance(tripId: ID, ambulanceId: ID, crewIds: ID[]): AmbulanceTrip {
  const user = assertCan("ambulance", "create");
  const trip = loadTrip(tripId);
  assertFacilityAccess(user, trip.facilityId, "This call");
  if (trip.tripStatus !== "awaiting-dispatch") throw new RuleError("This call already has an ambulance or is closed.");
  const amb = loadAmbulance(ambulanceId);
  if (amb.facilityId !== trip.facilityId) throw new RuleError("Choose an ambulance from this facility.");
  if (amb.ambulanceStatus !== "available") throw new RuleError(`${amb.callSign} is not available.`);

  const unique = [...new Set(crewIds)];
  const crew = unique.map((id) => {
    const p: Practitioner | undefined = findRecord("practitioners", id);
    const role = p ? CREW_ROLE_OF[p.role] : undefined;
    if (!p || !role || p.employmentStatus !== "active" || !p.facilityIds.includes(trip.facilityId)) throw new RuleError("Every crew member must be ambulance staff at this facility.");
    if (activeTripOf(p.id)) throw new RuleError(`${staffName(p)} is already out on another call.`);
    return { role, practitionerId: p.id };
  });
  if (!crew.some((c) => c.role === "driver")) throw new RuleError("The crew needs a driver.");
  if (!crew.some((c) => c.role === "paramedic" || c.role === "emt")) throw new RuleError("The crew needs a paramedic or an EMT.");
  if (trip.priority === "red" && !crew.some((c) => c.role === "paramedic")) throw new RuleError("A red (life-threatening) call needs a paramedic on the crew.");
  if (trip.priority === "red" && amb.type !== "ALS") throw new RuleError("A red call needs an advanced life support (ALS) ambulance.");

  updateRecord("ambulances", amb.id, { ambulanceStatus: "on-call" }, user.id);
  const updated = updateRecord("ambulanceTrips", trip.id, { ambulanceId: amb.id, crew, ...withStatus(trip, "dispatched", user.id) }, user.id);
  logAudit({ action: "update", resourceType: "AmbulanceTrip", resourceId: trip.id, patientId: trip.patientId, facilityId: trip.facilityId, summary: `${amb.callSign} sent to ${trip.reference}` });
  return updated;
}

/** Cancel a call (for example a duplicate call, or the patient came in by car). The ambulance is freed. */
export function cancelAmbulanceCall(tripId: ID, reason: string): AmbulanceTrip {
  const user = assertCan("ambulance", "create");
  const trip = loadTrip(tripId);
  assertFacilityAccess(user, trip.facilityId, "This call");
  if (!["awaiting-dispatch", "dispatched"].includes(trip.tripStatus)) throw new RuleError("Only a call that is waiting or on its way to the scene can be cancelled.");
  if (richTextLength(reason) < 5) throw new RuleError("Give a reason for cancelling.");
  if (trip.ambulanceId) updateRecord("ambulances", trip.ambulanceId, { ambulanceStatus: "available" }, user.id);
  const updated = updateRecord("ambulanceTrips", trip.id, { ...withStatus(trip, "cancelled", user.id), outcomeReason: reason.trim() }, user.id);
  logAudit({ action: "status-change", resourceType: "AmbulanceTrip", resourceId: trip.id, facilityId: trip.facilityId, summary: `${trip.reference} cancelled: ${richTextToPlain(reason)}` });
  return updated;
}

/** Take an ambulance off the road (with a reason) or put it back. Not while it is on a call. */
export function setAmbulanceInService(ambulanceId: ID, inService: boolean, reason?: string): Ambulance {
  const user = assertCan("ambulance", "create");
  const amb = loadAmbulance(ambulanceId);
  assertFacilityAccess(user, amb.facilityId, "This ambulance");
  if (amb.ambulanceStatus === "on-call") throw new RuleError(`${amb.callSign} is on a call.`);
  if (!inService && richTextLength(reason) < 3) throw new RuleError("Say why it is off the road.");
  const updated = updateRecord("ambulances", amb.id, inService ? { ambulanceStatus: "available", outOfServiceReason: undefined } : { ambulanceStatus: "out-of-service", outOfServiceReason: reason!.trim() }, user.id);
  logAudit({ action: "update", resourceType: "Ambulance", resourceId: amb.id, facilityId: amb.facilityId, summary: inService ? `${amb.callSign} back in service` : `${amb.callSign} off the road: ${richTextToPlain(reason)}` });
  return updated;
}
