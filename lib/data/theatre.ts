/**
 * Theatre: schedule, surgical team, pre-op and post-op checklists and the
 * operation note. Completing an operation puts the procedure fee on the invoice.
 */
import type { ChecklistItem, FacilityScope, ID, Practitioner, TheatreBooking, TheatreTeamRole } from "@/lib/types";
import { findProcedure } from "@/lib/codes/procedures";
import { richTextLength } from "@/lib/utils/rich-text";
import { addMinutesIso, lagosDate, nowIso } from "@/lib/utils/time";
import { assertCan, inFacilities, requireFacility, resolveScope } from "./access";
import { logAudit } from "./audit";
import { postCharge } from "./billing";
import { NotFoundError, RuleError } from "./errors";
import { activeOnly, findRecord, insertRecord, listRecords, updateRecord } from "./records";
import { staffName } from "./staff";
import { cosignFor, gradeOf } from "./supervision";

/**
 * Which theatre roles a staff member can fill. Interns are recognised by job
 * title; residents by grade (a resident may lead, with an attending's
 * co-signature). Anaesthetists by specialty.
 */
export function teamRolesFor(p: Practitioner): TheatreTeamRole[] {
  if (p.role === "doctor" || p.role === "specialist") {
    if (p.specialty === "Anaesthesia") return ["anaesthetist"];
    if (/house officer|intern/i.test(p.title)) return ["intern"];
    if (gradeOf(p) === "resident") return ["surgeon", "resident", "assistant"];
    return ["surgeon", "assistant"];
  }
  if (p.role === "nurse" || p.role === "theatre-coordinator") return ["scrub-nurse", "circulating-nurse"];
  return [];
}

export const THEATRES = ["Theatre 1 (general)", "Theatre 2 (obstetric)", "Minor procedures room"];

const DEFAULT_PRE_OP = ["Consent signed", "Nil by mouth confirmed", "Anaesthetic review", "Surgical site marked", "Blood grouped and saved", "HMO pre-authorisation (if insured)"];
const DEFAULT_POST_OP = ["Swab and instrument count correct", "Specimens labelled and sent", "Post-op orders written", "Handover to recovery nurse"];

const toChecklist = (labels: string[]): ChecklistItem[] => labels.map((label) => ({ label, done: false }));

export function getTheatreSchedule(filter: { scope?: FacilityScope; date?: string; patientId?: ID } = {}): TheatreBooking[] {
  assertCan("theatre", "view");
  const ids = resolveScope(filter.scope);
  return activeOnly(listRecords("theatreBookings"))
    .filter((b) => inFacilities(b.facilityId, ids))
    .filter((b) => !filter.date || lagosDate(b.scheduledStart) === filter.date)
    .filter((b) => !filter.patientId || b.patientId === filter.patientId)
    .sort((a, b) => a.scheduledStart.localeCompare(b.scheduledStart));
}

const endOf = (b: Pick<TheatreBooking, "scheduledStart" | "durationMinutes">) => addMinutesIso(b.scheduledStart, b.durationMinutes);
const isLive = (b: TheatreBooking) => b.bookingStatus === "scheduled" || b.bookingStatus === "in-theatre";

/** Clashes with the same theatre or the same team member. Shown as warnings; the theatre clash blocks booking. */
export function findTheatreClashes(input: { facilityId: ID; theatreName: string; scheduledStart: string; durationMinutes: number; team: { practitionerId: ID }[] }, ignoreId?: ID): string[] {
  const end = endOf(input);
  const overlapping = activeOnly(listRecords("theatreBookings")).filter(
    (b) => b.id !== ignoreId && isLive(b) && b.facilityId === input.facilityId && b.scheduledStart < end && input.scheduledStart < endOf(b),
  );
  const messages: string[] = [];
  if (overlapping.some((b) => b.theatreName === input.theatreName)) messages.push(`${input.theatreName} is already booked at that time.`);
  for (const member of input.team) {
    if (overlapping.some((b) => b.team.some((t) => t.practitionerId === member.practitionerId))) {
      const p = findRecord("practitioners", member.practitionerId);
      messages.push(`${p ? staffName(p) : "A team member"} is in another operation at that time.`);
    }
  }
  return messages;
}

export function bookTheatre(
  input: { patientId: ID; encounterId?: ID; procedureId: ID; departmentId?: ID; theatreName: string; scheduledStart: string; team: { practitionerId: ID; role: TheatreTeamRole }[] },
  facilityId?: ID,
): TheatreBooking {
  const user = assertCan("theatre", "create");
  const facility = requireFacility(facilityId);
  const procedure = findProcedure(input.procedureId);
  if (!procedure) throw new NotFoundError("Procedure", input.procedureId);
  if (input.scheduledStart <= nowIso()) throw new RuleError("Choose a time in the future.");
  if (input.departmentId) {
    // The procedure must be one this department does, at this facility
    const department = findRecord("departments", input.departmentId);
    if (!department || department.facilityId !== facility) throw new RuleError("Choose a department at this facility.");
    if (procedure.departmentCode.toLowerCase() !== department.code.toLowerCase()) throw new RuleError(`${department.name} does not do ${procedure.name.toLowerCase()}. Choose another department or procedure.`);
  }
  if (!input.team.some((t) => t.role === "surgeon")) throw new RuleError("Add a surgeon to the team.");
  // Every team member must be real, active, work here and be able to fill their role
  const members = input.team.map((t) => {
    const p = findRecord("practitioners", t.practitionerId);
    if (!p || p.recordStatus !== "active" || p.employmentStatus !== "active" || !p.facilityIds.includes(facility)) throw new RuleError("Every team member must be active staff at this facility.");
    if (!teamRolesFor(p).includes(t.role)) throw new RuleError(`${staffName(p)} cannot be on the team as ${t.role.replace("-", " ")}.`);
    return { ...t, practitioner: p };
  });
  // No attending surgeon on the team: the lead resident's supervising attending must co-sign
  const surgeons = members.filter((m) => m.role === "surgeon").map((m) => m.practitioner);
  const hasAttendingSurgeon = surgeons.some((p) => gradeOf(p) === "attending");
  const cosign = hasAttendingSurgeon ? undefined : cosignFor(surgeons[0]);
  // The team can be any size, but each person fills only one place on it
  if (new Set(input.team.map((t) => t.practitionerId)).size !== input.team.length) throw new RuleError("One person cannot fill two places on the team.");
  if (procedure.category !== "minor" && !input.team.some((t) => t.role === "anaesthetist")) throw new RuleError("Add an anaesthetist for this procedure.");
  const clashes = findTheatreClashes({ ...input, facilityId: facility, durationMinutes: procedure.durationMinutes });
  if (clashes.some((c) => c.includes("already booked"))) throw new RuleError(clashes.join(" "));

  const booking = insertRecord(
    "theatreBookings",
    {
      facilityId: facility,
      patientId: input.patientId,
      encounterId: input.encounterId,
      procedureId: procedure.id,
      departmentId: input.departmentId,
      theatreName: input.theatreName,
      scheduledStart: input.scheduledStart,
      durationMinutes: procedure.durationMinutes,
      team: input.team,
      bookingStatus: "scheduled",
      preOpChecklist: toChecklist(DEFAULT_PRE_OP),
      postOpChecklist: toChecklist(DEFAULT_POST_OP),
      cosign,
    },
    user.id,
    "thr",
  );
  logAudit({ action: "create", resourceType: "Appointment", resourceId: booking.id, patientId: input.patientId, facilityId: facility, summary: `Booked ${procedure.name} in ${input.theatreName}` });
  return booking;
}

function loadBooking(id: ID): TheatreBooking {
  const booking = findRecord("theatreBookings", id);
  if (!booking) throw new NotFoundError("Theatre booking", id);
  return booking;
}

/** Tick or untick one checklist item. */
export function setChecklistItem(id: ID, list: "pre" | "post", index: number, done: boolean): TheatreBooking {
  const user = assertCan("theatre", "update");
  const booking = loadBooking(id);
  const key = list === "pre" ? "preOpChecklist" : "postOpChecklist";
  const items = booking[key].map((item, i) => (i === index ? { label: item.label, done, doneBy: done ? user.id : undefined, doneAt: done ? nowIso() : undefined } : item));
  return updateRecord("theatreBookings", id, { [key]: items }, user.id);
}

/** Patient goes into theatre. Every pre-op item must be ticked. */
export function startOperation(id: ID): TheatreBooking {
  const user = assertCan("theatre", "update");
  const booking = loadBooking(id);
  if (booking.bookingStatus !== "scheduled") throw new RuleError("This operation is not scheduled.");
  const missing = booking.preOpChecklist.filter((i) => !i.done);
  if (missing.length) throw new RuleError(`Pre-op checklist not complete: ${missing.map((i) => i.label).join(", ")}.`);
  if (booking.cosign?.status === "pending") throw new RuleError("A resident is leading this operation. Their supervising attending must co-sign it before it starts.");
  const updated = updateRecord("theatreBookings", id, { bookingStatus: "in-theatre" }, user.id);
  logAudit({ action: "status-change", resourceType: "Appointment", resourceId: id, patientId: booking.patientId, facilityId: booking.facilityId, summary: "Patient in theatre" });
  return updated;
}

/** Close the operation: needs the note and every post-op item. Charges the procedure. */
export function completeOperation(id: ID, operationNote: string): TheatreBooking {
  const user = assertCan("theatre", "update");
  const booking = loadBooking(id);
  if (booking.bookingStatus !== "in-theatre") throw new RuleError("Start the operation first.");
  // The note may be rich text: count only the words people can see
  if (richTextLength(operationNote) < 20) throw new RuleError("Write the operation note (findings, procedure, plan).");
  const missing = booking.postOpChecklist.filter((i) => !i.done);
  if (missing.length) throw new RuleError(`Post-op checklist not complete: ${missing.map((i) => i.label).join(", ")}.`);
  const procedure = findProcedure(booking.procedureId)!;
  postCharge(
    { patientId: booking.patientId, facilityId: booking.facilityId, encounterId: booking.encounterId, category: "procedure", code: procedure.code, description: procedure.name, sourceType: "TheatreBooking", sourceId: booking.id },
    user.id,
  );
  const updated = updateRecord("theatreBookings", id, { bookingStatus: "completed", operationNote: operationNote.trim() }, user.id);
  logAudit({ action: "status-change", resourceType: "Procedure", resourceId: id, patientId: booking.patientId, facilityId: booking.facilityId, summary: `Completed ${procedure.name}` });
  return updated;
}

export function postponeOperation(id: ID, newStart: string, reason: string): TheatreBooking {
  const user = assertCan("theatre", "update");
  if (reason.trim().length < 5) throw new RuleError("Say why (at least 5 characters).");
  const booking = loadBooking(id);
  if (booking.bookingStatus !== "scheduled") throw new RuleError("Only scheduled operations can be moved.");
  if (newStart <= nowIso()) throw new RuleError("Choose a time in the future.");
  const clashes = findTheatreClashes({ ...booking, scheduledStart: newStart }, id);
  if (clashes.some((c) => c.includes("already booked"))) throw new RuleError(clashes.join(" "));
  logAudit({ action: "update", resourceType: "Appointment", resourceId: id, patientId: booking.patientId, facilityId: booking.facilityId, reason, summary: "Operation rescheduled" });
  return updateRecord("theatreBookings", id, { scheduledStart: newStart }, user.id);
}

export function cancelOperation(id: ID, reason: string): TheatreBooking {
  const user = assertCan("theatre", "update");
  // From the ReasonDialog's rich text editor: count only the words people can see
  if (richTextLength(reason) < 5) throw new RuleError("Say why (at least 5 characters).");
  const booking = loadBooking(id);
  if (!isLive(booking)) throw new RuleError("This operation is already closed.");
  logAudit({ action: "status-change", resourceType: "Appointment", resourceId: id, patientId: booking.patientId, facilityId: booking.facilityId, reason, summary: "Operation cancelled" });
  return updateRecord("theatreBookings", id, { bookingStatus: "cancelled" }, user.id);
}
