/**
 * Roster: shifts and the conflict check used by the weekly grid, the add-shift
 * form, swap requests and on-call.
 *
 * Blocks (cannot be saved):
 *  - inactive: the person is suspended or has left
 *  - on-leave: approved leave that day
 *  - licence: a clinician whose practising licence has expired by that day
 *  - duplicate: the same shift twice on one day
 * Warnings (saved only with a reason):
 *  - double-booked: two different shifts on one day
 *  - no-rest: a night shift followed by a morning shift
 *  - too-many: more than 5 shifts in one week (Monday to Sunday)
 *  - on-call-clash: a night shift on a night they are on call
 */
import type { FacilityScope, ID, OnCallSlot, Practitioner, Shift, ShiftType } from "@/lib/types";
import { can, REGULATOR_BY_ROLE } from "@/lib/permissions";
import { addDays, formatDate, lagosDate, mondayOf } from "@/lib/utils/time";
import { assertCan, assertFacilityAccess, requireFacility, resolveScope } from "./access";
import { logAudit } from "./audit";
import { NotFoundError, RuleError } from "./errors";
import { isOnLeave } from "./hr";
import { activeOnly, findRecord, insertRecord, listRecords, updateRecord } from "./records";
import { shiftSchema, type ShiftInput } from "./schemas";
import { staffName } from "./staff";
import { assertManages } from "./teams";

export const SHIFT_HOURS: Record<ShiftType, { label: string; start: string; end: string }> = {
  morning: { label: "Morning", start: "08:00", end: "14:00" },
  afternoon: { label: "Afternoon", start: "14:00", end: "20:00" },
  night: { label: "Night", start: "20:00", end: "08:00" },
};
/** More shifts than this in one week is a warning. */
export const MAX_SHIFTS_PER_WEEK = 5;

/** The 7 dates of the week starting on `monday` ("2026-12-07"). */
export function weekDates(monday: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

export function getShifts(filter: { scope?: FacilityScope; from?: string; to?: string; practitionerId?: ID } = {}): Shift[] {
  assertCan("roster", "view");
  const ids = resolveScope(filter.scope);
  return activeOnly(listRecords("shifts"))
    .filter((s) => ids.includes(s.facilityId))
    .filter((s) => (!filter.from || s.date >= filter.from) && (!filter.to || s.date <= filter.to))
    .filter((s) => !filter.practitionerId || s.practitionerId === filter.practitionerId)
    .sort((a, b) => a.date.localeCompare(b.date));
}

// ─── Conflicts ──────────────────────────────────────────────────────────

export type ConflictKind = "inactive" | "on-leave" | "licence" | "duplicate" | "double-booked" | "no-rest" | "too-many" | "on-call-clash";
const BLOCKING: ConflictKind[] = ["inactive", "on-leave", "licence", "duplicate"];

export interface RosterConflict {
  kind: ConflictKind;
  severity: "block" | "warn";
  practitionerId: ID;
  date: string;
  shiftIds: ID[];
  message: string;
}

/** Can this person be put on a roster at all? (Not HMO reps, cleaners, porters or the group admin.) */
export function isRosterable(p: Practitioner): boolean {
  return p.role !== "group-super-admin" && can(p.role, "roster", "view");
}

/** Problems with the person themselves on a date: suspended, on leave, licence lapsed. */
export function personBlocks(p: Practitioner, date: string): { kind: ConflictKind; message: string } | undefined {
  const name = staffName(p);
  if (p.employmentStatus === "suspended" || p.employmentStatus === "exited") return { kind: "inactive", message: `${name} is ${p.employmentStatus === "exited" ? "no longer employed" : "suspended"}.` };
  if (isOnLeave(p.id, date)) return { kind: "on-leave", message: `${name} is on approved leave on ${formatDate(date)}.` };
  if (REGULATOR_BY_ROLE[p.role] && (!p.licence || p.licence.expiryDate < date)) {
    return { kind: "licence", message: p.licence ? p.licence.expiryDate < lagosDate() ? `${name}'s ${p.licence.regulator} licence expired on ${formatDate(p.licence.expiryDate)}.` : `${name}'s ${p.licence.regulator} licence expires on ${formatDate(p.licence.expiryDate)}, before this date.` : `${name} has no practising licence on file.` };
  }
  return undefined;
}

/** Does an on-call slot cover the night of this date? */
const onCallThatNight = (slots: OnCallSlot[], date: string) => slots.filter((o) => lagosDate(o.start) <= date && date < lagosDate(o.end));

/** Every conflict in one person's shifts (and their on-call). Pure: reads nothing else but leave and the person. */
export function personConflicts(p: Practitioner, shifts: Shift[], onCall: OnCallSlot[] = []): RosterConflict[] {
  const out: RosterConflict[] = [];
  const add = (kind: ConflictKind, date: string, shiftIds: ID[], message: string) => out.push({ kind, severity: BLOCKING.includes(kind) ? "block" : "warn", practitionerId: p.id, date, shiftIds, message });
  const name = staffName(p);
  const sorted = [...shifts].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));

  for (const s of sorted) {
    const blocked = personBlocks(p, s.date);
    if (blocked) add(blocked.kind, s.date, [s.id], blocked.message);

    const sameDay = sorted.filter((o) => o.date === s.date);
    const earlierSame = sameDay.find((o) => o.shiftType === s.shiftType && o.id !== s.id && sameDay.indexOf(o) < sameDay.indexOf(s));
    if (earlierSame) add("duplicate", s.date, [earlierSame.id, s.id], `${name} already has the ${SHIFT_HOURS[s.shiftType].label.toLowerCase()} shift on ${formatDate(s.date)}.`);
    // Report each double booking once, on the first shift of the day
    const types = new Set(sameDay.map((o) => o.shiftType));
    if (types.size > 1 && sameDay[0].id === s.id) {
      add("double-booked", s.date, sameDay.map((o) => o.id), `${name} has ${[...types].map((t) => SHIFT_HOURS[t].label.toLowerCase()).join(" and ")} shifts on ${formatDate(s.date)}.`);
    }
    if (s.shiftType === "night") {
      const morning = sorted.find((o) => o.date === addDays(s.date, 1) && o.shiftType === "morning");
      if (morning) add("no-rest", s.date, [s.id, morning.id], `${name} works a night shift on ${formatDate(s.date)} and the morning shift straight after.`);
      if (onCallThatNight(onCall, s.date).length > 0) add("on-call-clash", s.date, [s.id], `${name} is on call on the night of ${formatDate(s.date)} as well as working the night shift.`);
    }
  }

  // Too many shifts in a week: one warning per week
  const byWeek = new Map<string, Shift[]>();
  for (const s of sorted) byWeek.set(mondayOf(s.date), [...(byWeek.get(mondayOf(s.date)) ?? []), s]);
  for (const [monday, list] of byWeek) {
    if (list.length > MAX_SHIFTS_PER_WEEK) add("too-many", monday, list.map((s) => s.id), `${name} has ${list.length} shifts in the week of ${formatDate(monday)} (more than ${MAX_SHIFTS_PER_WEEK}).`);
  }
  return out;
}

/** Shifts and on-call of one person around a date range (a day either side, for night → morning). */
function personRota(practitionerId: ID, from: string, to: string): { shifts: Shift[]; onCall: OnCallSlot[] } {
  const start = addDays(mondayOf(from), -1);
  const end = addDays(to, 7);
  return {
    shifts: activeOnly(listRecords("shifts")).filter((s) => s.practitionerId === practitionerId && s.date >= start && s.date <= end),
    onCall: activeOnly(listRecords("onCallSlots")).filter((o) => o.practitionerId === practitionerId && lagosDate(o.end) >= start && lagosDate(o.start) <= end),
  };
}

/** Conflicts for everyone rostered at these facilities between two dates. */
export function getRosterConflicts(filter: { scope?: FacilityScope; from: string; to: string }): RosterConflict[] {
  const people = new Set(getShifts(filter).map((s) => s.practitionerId));
  return [...people].flatMap((id) => {
    const p = findRecord("practitioners", id);
    if (!p) return [];
    const rota = personRota(id, filter.from, filter.to);
    return personConflicts(p, rota.shifts, rota.onCall)// Weekly warnings are dated on the Monday, which can be before `from`
      .filter((c) => c.date >= (c.kind === "too-many" ? mondayOf(filter.from) : filter.from) && c.date <= filter.to);
  });
}

/** What adding this shift would cause, before saving it (for the form's warnings). */
export function checkShift(input: Pick<Shift, "practitionerId" | "date" | "shiftType">): RosterConflict[] {
  const p = findRecord("practitioners", input.practitionerId);
  if (!p) return [];
  const rota = personRota(p.id, input.date, input.date);
  const candidate = { ...input, id: "new", createdAt: "9999" } as Shift;
  return personConflicts(p, [...rota.shifts, candidate], rota.onCall).filter((c) => c.shiftIds.includes("new"));
}

/** Throw the first block, or the warnings if no reason was given to save anyway. */
export function enforceConflicts(conflicts: RosterConflict[], overrideReason?: string): void {
  const block = conflicts.find((c) => c.severity === "block");
  if (block) throw new RuleError(block.message);
  const warnings = conflicts.filter((c) => c.severity === "warn");
  if (warnings.length > 0 && !overrideReason) throw new RuleError(`${warnings.map((w) => w.message).join(" ")} Give a reason to save it anyway.`);
}

/** Check that a person can be rostered at this facility. */
export function assertRosterable(p: Practitioner | undefined, facilityId: ID): Practitioner {
  if (!p || !isRosterable(p)) throw new RuleError("Choose a member of clinical or ward staff.");
  if (!p.facilityIds.includes(facilityId)) throw new RuleError(`${staffName(p)} does not work at this facility.`);
  return p;
}

// ─── Changing the roster ────────────────────────────────────────────────

/** Add a shift. Blocks stop it; warnings need a reason, which is kept on the shift. */
export function addShift(input: ShiftInput, facilityId?: ID): { shift: Shift; conflicts: RosterConflict[] } {
  const user = assertCan("roster", "create");
  const data = shiftSchema.parse(input);
  const facility = requireFacility(facilityId);
  assertFacilityAccess(user, facility, "That facility");
  const p = assertRosterable(findRecord("practitioners", data.practitionerId), facility);
  assertManages(user, p, "roster");
  const department = findRecord("departments", data.departmentId);
  if (!department || department.facilityId !== facility) throw new RuleError("Choose a department at this facility.");
  if (data.date < lagosDate()) throw new RuleError("The roster for past days cannot change. Correct attendance instead.");
  const conflicts = checkShift(data);
  enforceConflicts(conflicts, data.overrideReason);
  const shift = insertRecord(
    "shifts",
    { facilityId: facility, practitionerId: p.id, departmentId: data.departmentId, date: data.date, shiftType: data.shiftType, overrideReason: conflicts.length ? data.overrideReason : undefined },
    user.id,
    "shf",
  );
  logAudit({ action: "create", resourceType: "Shift", resourceId: shift.id, facilityId: facility, reason: shift.overrideReason, summary: `${SHIFT_HOURS[shift.shiftType].label} shift on ${formatDate(shift.date)} for ${staffName(p)}${conflicts.length ? " (saved despite a warning)" : ""}` });
  return { shift, conflicts };
}

/** Take a shift off the roster. It is archived, not deleted. Past shifts stay. */
export function removeShift(id: ID): Shift {
  const user = assertCan("roster", "update");
  const shift = findRecord("shifts", id);
  if (!shift || shift.recordStatus !== "active") throw new NotFoundError("Shift", id);
  assertFacilityAccess(user, shift.facilityId, "That shift");
  if (shift.date < lagosDate()) throw new RuleError("Past shifts cannot be removed.");
  const p = findRecord("practitioners", shift.practitionerId);
  assertManages(user, p, "roster");
  const updated = updateRecord("shifts", id, { recordStatus: "archived" }, user.id);
  logAudit({ action: "status-change", resourceType: "Shift", resourceId: id, facilityId: shift.facilityId, summary: `${SHIFT_HOURS[shift.shiftType].label} shift on ${formatDate(shift.date)} removed${p ? ` for ${staffName(p)}` : ""}` });
  return updated;
}
