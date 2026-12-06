/**
 * Ready-to-show rows for the Theatre page: one day's operations with the
 * patient, procedure, team names, checklist progress and any clashes, plus
 * the staff lists the booking form needs.
 */
import type { FacilityScope, ID, Practitioner, ProcedureDef, TheatreBooking, TheatreTeamRole } from "@/lib/types";
import { findProcedure, PROCEDURES } from "@/lib/codes/procedures";
import { can } from "@/lib/permissions";
import { addMinutesIso } from "@/lib/utils/time";
import { allowedFacilityIds, assertCan } from "./access";
import { patientBrief, type PatientBrief } from "./front-office";
import { activeOnly, findRecord, listRecords } from "./records";
import { staffName } from "./staff";
import { findTheatreClashes, getTheatreSchedule, THEATRES } from "./theatre";

export const TEAM_ROLE_LABEL: Record<TheatreTeamRole, string> = {
  surgeon: "Surgeon",
  assistant: "Assistant",
  anaesthetist: "Anaesthetist",
  "scrub-nurse": "Scrub nurse",
  "circulating-nurse": "Circulating nurse",
};

export interface TheatreRow {
  booking: TheatreBooking;
  patient: PatientBrief;
  procedure: ProcedureDef;
  end: string;
  team: { practitionerId: ID; role: TheatreTeamRole; name: string }[];
  preDone: number;
  postDone: number;
  /** Team members double-booked at the same time (warnings) */
  clashes: string[];
  facilityName: string;
}

/** Just enough about a staff member to choose them for the team. */
export interface TeamOption {
  id: ID;
  name: string;
  detail: string;
  roles: TheatreTeamRole[];
}

export interface TheatreDesk {
  can: { book: boolean; update: boolean };
  rows: TheatreRow[];
  theatres: string[];
  procedures: ProcedureDef[];
}

const active = (p: Practitioner) => p.recordStatus === "active" && p.employmentStatus === "active";

/** Which theatre roles a staff member can fill. */
function teamRolesFor(p: Practitioner): TheatreTeamRole[] {
  if (p.role === "doctor" || p.role === "specialist") {
    if (p.specialty === "Anaesthesia") return ["anaesthetist"];
    return ["surgeon", "assistant"];
  }
  if (p.role === "nurse" || p.role === "theatre-coordinator") return ["scrub-nurse", "circulating-nurse"];
  return [];
}

export function getTheatreDesk(scope: FacilityScope | undefined, date: string): TheatreDesk {
  const user = assertCan("theatre", "view");
  const bookings = getTheatreSchedule({ scope, date });
  const rows: TheatreRow[] = [];
  for (const booking of bookings) {
    const patient = findRecord("patients", booking.patientId);
    const procedure = findProcedure(booking.procedureId);
    if (!patient || !procedure) continue;
    const live = booking.bookingStatus === "scheduled" || booking.bookingStatus === "in-theatre";
    rows.push({
      booking,
      patient: patientBrief(patient, booking.facilityId),
      procedure,
      end: addMinutesIso(booking.scheduledStart, booking.durationMinutes),
      team: booking.team.map((t) => {
        const p = findRecord("practitioners", t.practitionerId);
        return { ...t, name: p ? staffName(p) : "Unknown" };
      }),
      preDone: booking.preOpChecklist.filter((i) => i.done).length,
      postDone: booking.postOpChecklist.filter((i) => i.done).length,
      clashes: live ? findTheatreClashes(booking, booking.id).filter((c) => !c.includes("already booked")) : [],
      facilityName: findRecord("facilities", booking.facilityId)?.name ?? "",
    });
  }
  return {
    can: { book: can(user.role, "theatre", "create"), update: can(user.role, "theatre", "update") },
    rows,
    theatres: THEATRES,
    procedures: PROCEDURES.filter((p) => p.category !== "diagnostic"),
  };
}

/** Staff at this facility who can join a theatre team. No phone numbers or licence details. */
export function getTheatreTeamOptions(facilityId: ID): TeamOption[] {
  const user = assertCan("theatre", "create");
  if (!allowedFacilityIds(user).includes(facilityId)) return [];
  return activeOnly(listRecords("practitioners"))
    .filter((p) => active(p) && p.facilityIds.includes(facilityId))
    .map((p) => ({ id: p.id, name: staffName(p), detail: p.title, roles: teamRolesFor(p) }))
    .filter((o) => o.roles.length > 0)
    .sort((a, b) => a.name.localeCompare(b.name));
}
