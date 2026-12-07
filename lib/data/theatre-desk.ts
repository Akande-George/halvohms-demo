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
import { cosignStatusText, gradeOf } from "./supervision";
import { findTheatreClashes, getTheatreSchedule, THEATRES } from "./theatre";

export const TEAM_ROLE_LABEL: Record<TheatreTeamRole, string> = {
  surgeon: "Surgeon",
  assistant: "Assistant",
  resident: "Resident",
  intern: "Intern",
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
  /** "Awaiting co-signature by Dr …" when a resident leads; null otherwise */
  cosignText: string | null;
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

/**
 * Which theatre roles a staff member can fill. Doctors in training are
 * recognised by job title: house officers and interns join as interns,
 * residents and registrars as residents (and can assist).
 */
function teamRolesFor(p: Practitioner): TheatreTeamRole[] {
  if (p.role === "doctor" || p.role === "specialist") {
    if (p.specialty === "Anaesthesia") return ["anaesthetist"];
    // Interns by job title; residents by grade. A resident may lead (with an attending's co-signature).
    if (/house officer|intern/i.test(p.title)) return ["intern"];
    if (gradeOf(p) === "resident") return ["surgeon", "resident", "assistant"];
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
      cosignText: cosignStatusText(booking.cosign),
      facilityName: findRecord("facilities", booking.facilityId)?.name ?? "",
    });
  }
  return {
    can: { book: can(user, "theatre", "create"), update: can(user, "theatre", "update") },
    rows,
    theatres: THEATRES,
    procedures: PROCEDURES.filter((p) => p.category !== "diagnostic"),
  };
}

/** True if the procedure is done by this department (matched on the department code). */
export function procedureBelongsTo(procedure: ProcedureDef, departmentCode: string): boolean {
  return procedure.departmentCode.toLowerCase() === departmentCode.toLowerCase();
}

/**
 * Departments at this facility that book operations, each with its own
 * procedures. The booking form asks for the department first, then lists
 * only that department's procedures.
 */
export function getTheatreDepartments(facilityId: ID): { id: ID; name: string; procedures: ProcedureDef[] }[] {
  assertCan("theatre", "view");
  const bookable = PROCEDURES.filter((p) => p.category !== "diagnostic");
  return activeOnly(listRecords("departments"))
    .filter((d) => d.facilityId === facilityId && d.kind === "clinical")
    .map((d) => ({ id: d.id, name: d.name, procedures: bookable.filter((p) => procedureBelongsTo(p, d.code)) }))
    .filter((d) => d.procedures.length > 0);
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
