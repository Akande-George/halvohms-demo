/**
 * Read views for the ambulance screens: the dispatcher's live board and
 * fleet, the choices when sending an ambulance, and the crew's own trip.
 * Patient names are only filled in for staff who may see patient records
 * (drivers see the caller's description only).
 */
import type { Ambulance, AmbulanceTrip, CrewRole, FacilityScope, ID, Practitioner } from "@/lib/types";
import { can } from "@/lib/permissions";
import { lagosDate } from "@/lib/utils/time";
import { assertCan, assertFacilityAccess, canAccessPatient, inFacilities, resolveScope } from "./access";
import { activeTripOf, CREW_ROLE_OF, LIVE_TRIP, loadTrip } from "./ambulance";
import { NEXT_STEP } from "./ambulance-crew";
import { activeOnly, findRecord, listRecords } from "./records";
import { staffName } from "./staff";

export const TRIP_STATUS_LABEL: Record<AmbulanceTrip["tripStatus"], string> = {
  "awaiting-dispatch": "Waiting for an ambulance",
  dispatched: "On the way to the scene",
  "on-scene": "At the scene",
  transporting: "Bringing the patient in",
  arrived: "Arrived, handing over",
  "handed-over": "Handed over",
  "no-transport": "Closed at the scene",
  cancelled: "Cancelled",
};

export const PRIORITY_LABEL = { red: "Red: life-threatening", amber: "Amber: serious", green: "Green: minor" } as const;
export const CREW_ROLE_LABEL: Record<CrewRole, string> = { paramedic: "Paramedic", emt: "EMT", driver: "Driver" };

export interface TripRow {
  trip: AmbulanceTrip;
  facilityName: string;
  ambulance?: Pick<Ambulance, "id" | "callSign" | "type" | "plateNumber">;
  crew: { id: ID; name: string; role: CrewRole }[];
  /** The linked patient's name, for staff who may see it */
  patientName?: string;
  /** Who the caller described, e.g. "Man, about 40" */
  casualtyText: string;
  minutesSinceCall: number;
  /** Call to arrival at the scene, once known */
  responseMinutes?: number;
  /** Label for the next status button, if there is one */
  nextStep?: string;
}

const minutesBetween = (from: string, to: string) => Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 60_000));

function casualtyText(t: AmbulanceTrip): string {
  const who = t.casualty.gender === "male" ? "Man" : t.casualty.gender === "female" ? "Woman" : "Person";
  const age = t.casualty.approxAge !== undefined ? `, about ${t.casualty.approxAge}` : "";
  return t.casualty.name ? `${t.casualty.name} (${who.toLowerCase()}${age})` : `${who}${age}`;
}

function toRow(t: AmbulanceTrip, user: Practitioner): TripRow {
  const amb = t.ambulanceId ? findRecord("ambulances", t.ambulanceId) : undefined;
  const patient = t.patientId ? findRecord("patients", t.patientId) : undefined;
  const onScene = t.timeline.find((s) => s.status === "on-scene");
  return {
    trip: t,
    facilityName: findRecord("facilities", t.facilityId)?.name ?? "",
    ambulance: amb && { id: amb.id, callSign: amb.callSign, type: amb.type, plateNumber: amb.plateNumber },
    crew: t.crew.map((c) => {
      const p = findRecord("practitioners", c.practitionerId);
      return { id: c.practitionerId, name: p ? staffName(p) : "Crew", role: c.role };
    }),
    patientName: patient && can(user.role, "patients", "view") && canAccessPatient(user, patient) ? `${patient.name.given} ${patient.name.family}` : undefined,
    casualtyText: casualtyText(t),
    minutesSinceCall: minutesBetween(t.createdAt, new Date().toISOString()),
    responseMinutes: onScene ? minutesBetween(t.createdAt, onScene.at) : undefined,
    nextStep: NEXT_STEP[t.tripStatus]?.label,
  };
}

const PRIORITY_ORDER = { red: 0, amber: 1, green: 2 };

export interface FleetRow {
  ambulance: Ambulance;
  facilityName: string;
  /** The call it is on, if any */
  tripReference?: string;
}

/** The dispatcher's board: live calls (most urgent first), today's finished trips, and the fleet. */
export function getDispatchBoard(scope?: FacilityScope): { live: TripRow[]; finished: TripRow[]; fleet: FleetRow[] } {
  const user = assertCan("ambulance", "view");
  const ids = resolveScope(scope);
  const trips = activeOnly(listRecords("ambulanceTrips")).filter((t) => inFacilities(t.facilityId, ids));
  const today = lagosDate();
  const live = trips
    .filter((t) => LIVE_TRIP.includes(t.tripStatus))
    .sort((a, b) => Number(b.tripStatus === "awaiting-dispatch") - Number(a.tripStatus === "awaiting-dispatch") || PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] || a.createdAt.localeCompare(b.createdAt))
    .map((t) => toRow(t, user));
  const finished = trips
    .filter((t) => !LIVE_TRIP.includes(t.tripStatus) && lagosDate(t.updatedAt) === today)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map((t) => toRow(t, user));
  const onCall = new Map(trips.filter((t) => LIVE_TRIP.includes(t.tripStatus) && t.ambulanceId).map((t) => [t.ambulanceId!, t.reference]));
  const fleet = activeOnly(listRecords("ambulances"))
    .filter((a) => inFacilities(a.facilityId, ids))
    .sort((a, b) => a.callSign.localeCompare(b.callSign))
    .map((a) => ({ ambulance: a, facilityName: findRecord("facilities", a.facilityId)?.name ?? "", tripReference: onCall.get(a.id) }));
  return { live, finished, fleet };
}

/** One trip, for its window. */
export function getAmbulanceTrip(id: ID): TripRow {
  const user = assertCan("ambulance", "view");
  const trip = loadTrip(id);
  assertFacilityAccess(user, trip.facilityId, "This trip");
  return toRow(trip, user);
}

export interface CrewOption {
  id: ID;
  name: string;
  role: CrewRole;
}

/** Free ambulances and free crew at the call's facility, for sending an ambulance. */
export function getDispatchOptions(tripId: ID): { ambulances: Ambulance[]; crew: CrewOption[] } {
  const user = assertCan("ambulance", "create");
  const trip = loadTrip(tripId);
  assertFacilityAccess(user, trip.facilityId, "This call");
  const ambulances = activeOnly(listRecords("ambulances")).filter((a) => a.facilityId === trip.facilityId && a.ambulanceStatus === "available");
  const crew = activeOnly(listRecords("practitioners"))
    .filter((p) => p.employmentStatus === "active" && p.facilityIds.includes(trip.facilityId) && CREW_ROLE_OF[p.role] && !activeTripOf(p.id))
    .map((p) => ({ id: p.id, name: staffName(p), role: CREW_ROLE_OF[p.role]! }))
    .sort((a, b) => a.role.localeCompare(b.role) || a.name.localeCompare(b.name));
  return { ambulances, crew };
}

/** The trip the signed-in crew member is on now, if any. */
export function getMyTrip(): TripRow | null {
  const user = assertCan("ambulance", "view");
  const trip = activeTripOf(user.id);
  return trip ? toRow(trip, user) : null;
}
