/**
 * Roster and on-call: weekly shift grid, conflict warnings, swap requests.
 *
 * Conflicts we flag:
 *  - double booking: more than one shift for one person on the same day
 *  - no rest: a night shift followed by a morning shift the next day
 *  - on leave: rostered during approved leave
 */
import type { FacilityScope, ID, OnCallSlot, Shift, ShiftSwapRequest, ShiftType } from "@/lib/types";
import { addDaysIso, lagosToIso } from "@/lib/utils/time";
import { assertCan, requireFacility, resolveScope } from "./access";
import { logAudit } from "./audit";
import { NotFoundError, PermissionError, RuleError } from "./errors";
import { isOnLeave } from "./hr";
import { activeOnly, findRecord, insertRecord, listRecords, updateRecord } from "./records";

/** The 7 dates of the week starting on `monday` ("2026-12-07"). */
export function weekDates(monday: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDaysIso(lagosToIso(monday, "12:00"), i).slice(0, 10));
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

export interface RosterConflict {
  kind: "double-booked" | "no-rest" | "on-leave";
  practitionerId: ID;
  date: string;
  shiftIds: ID[];
  message: string;
}

const nextDay = (date: string) => addDaysIso(lagosToIso(date, "12:00"), 1).slice(0, 10);

function conflictsIn(shifts: Shift[]): RosterConflict[] {
  const conflicts: RosterConflict[] = [];
  const byPerson = new Map<ID, Shift[]>();
  for (const s of shifts) byPerson.set(s.practitionerId, [...(byPerson.get(s.practitionerId) ?? []), s]);
  for (const [practitionerId, list] of byPerson) {
    const p = findRecord("practitioners", practitionerId);
    const name = p ? `${p.name.given} ${p.name.family}` : "Staff member";
    for (const s of list) {
      const sameDay = list.filter((o) => o.date === s.date);
      // Report each double booking once, on its first shift
      if (sameDay.length > 1 && sameDay[0].id === s.id) {
        conflicts.push({ kind: "double-booked", practitionerId, date: s.date, shiftIds: sameDay.map((o) => o.id), message: `${name} is rostered for ${sameDay.map((o) => o.shiftType).join(" and ")} on ${s.date}.` });
      }
      if (s.shiftType === "night") {
        const morning = list.find((o) => o.date === nextDay(s.date) && o.shiftType === "morning");
        if (morning) conflicts.push({ kind: "no-rest", practitionerId, date: s.date, shiftIds: [s.id, morning.id], message: `${name} works a night shift on ${s.date} then a morning shift the next day.` });
      }
      if (isOnLeave(practitionerId, s.date)) conflicts.push({ kind: "on-leave", practitionerId, date: s.date, shiftIds: [s.id], message: `${name} is on approved leave on ${s.date}.` });
    }
  }
  return conflicts;
}

export function getRosterConflicts(filter: { scope?: FacilityScope; from?: string; to?: string } = {}): RosterConflict[] {
  return conflictsIn(getShifts(filter));
}

/** Add a shift. Returns the conflicts it creates so the screen can warn (it is still saved). */
export function addShift(input: { practitionerId: ID; departmentId: ID; date: string; shiftType: ShiftType }, facilityId?: ID): { shift: Shift; conflicts: RosterConflict[] } {
  const user = assertCan("roster", "create");
  const facility = requireFacility(facilityId);
  const shift = insertRecord("shifts", { facilityId: facility, ...input }, user.id, "shf");
  const conflicts = conflictsIn(activeOnly(listRecords("shifts")).filter((s) => s.practitionerId === input.practitionerId)).filter((c) => c.shiftIds.includes(shift.id));
  return { shift, conflicts };
}

/** Remove a shift from the roster (archived, not deleted). */
export function removeShift(id: ID): Shift {
  const user = assertCan("roster", "update");
  return updateRecord("shifts", id, { recordStatus: "archived" }, user.id);
}

// ─── Swaps ──────────────────────────────────────────────────────────────

export function getSwapRequests(scope?: FacilityScope): ShiftSwapRequest[] {
  assertCan("roster", "view");
  const ids = resolveScope(scope);
  return activeOnly(listRecords("swapRequests")).filter((s) => ids.includes(s.facilityId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Staff ask a colleague to take one of their own shifts. */
export function requestSwap(shiftId: ID, toPractitionerId: ID, reason: string): ShiftSwapRequest {
  const user = assertCan("roster", "view");
  const shift = findRecord("shifts", shiftId);
  if (!shift) throw new NotFoundError("Shift", shiftId);
  if (shift.practitionerId !== user.id) throw new PermissionError("You can only swap your own shifts.");
  if (toPractitionerId === user.id) throw new RuleError("Choose a colleague.");
  if (!reason.trim()) throw new RuleError("Give a reason.");
  return insertRecord("swapRequests", { facilityId: shift.facilityId, shiftId, fromPractitionerId: user.id, toPractitionerId, reason, swapStatus: "pending" }, user.id, "swp");
}

/** Approving a swap moves the shift to the colleague. */
export function decideSwap(id: ID, approve: boolean): ShiftSwapRequest {
  const user = assertCan("roster", "approve");
  const swap = findRecord("swapRequests", id);
  if (!swap) throw new NotFoundError("Swap request", id);
  if (swap.swapStatus !== "pending") throw new RuleError("This swap has already been decided.");
  if (approve) updateRecord("shifts", swap.shiftId, { practitionerId: swap.toPractitionerId }, user.id);
  logAudit({ action: "status-change", resourceType: "Shift", resourceId: swap.shiftId, facilityId: swap.facilityId, summary: `Shift swap ${approve ? "approved" : "rejected"}` });
  return updateRecord("swapRequests", id, { swapStatus: approve ? "approved" : "rejected" }, user.id);
}

// ─── On-call ────────────────────────────────────────────────────────────

export function getOnCall(filter: { scope?: FacilityScope; at?: string } = {}): OnCallSlot[] {
  assertCan("roster", "view");
  const ids = resolveScope(filter.scope);
  return activeOnly(listRecords("onCallSlots"))
    .filter((s) => ids.includes(s.facilityId))
    .filter((s) => !filter.at || (s.start <= filter.at && filter.at < s.end))
    .sort((a, b) => a.start.localeCompare(b.start));
}

export function addOnCall(input: { practitionerId: ID; specialty: string; start: string; end: string }, facilityId?: ID): OnCallSlot {
  const user = assertCan("roster", "create");
  if (input.end <= input.start) throw new RuleError("The on-call period must end after it starts.");
  return insertRecord("onCallSlots", { facilityId: requireFacility(facilityId), ...input }, user.id, "onc");
}
