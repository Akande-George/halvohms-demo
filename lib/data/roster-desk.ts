/**
 * Ready-to-show data for the roster page: the weekly grid with conflicts,
 * on-call nights, swap requests, and each person's own shifts.
 * Actions live in roster.ts, roster-swaps.ts and on-call.ts.
 */
import type { FacilityScope, ID, OnCallSlot, Practitioner, Shift, ShiftSwapRequest } from "@/lib/types";
import { can, ROLE_LABELS } from "@/lib/permissions";
import { addDays, formatTime, lagosDate, nowIso } from "@/lib/utils/time";
import { assertCan, resolveScope } from "./access";
import { isOnLeave } from "./hr";
import { canBeOnCall, getOnCall, ON_CALL_COVER } from "./on-call";
import { activeOnly, findRecord, listRecords } from "./records";
import { getRosterConflicts, getShifts, isRosterable, SHIFT_HOURS, weekDates, type RosterConflict } from "./roster";
import { getSwapRequests, swapConflicts } from "./roster-swaps";
import { staffName } from "./staff";
import { teamIds } from "./teams";

const name = (id?: ID) => {
  const p = id ? findRecord("practitioners", id) : undefined;
  return p ? staffName(p) : "";
};
const departmentName = (id?: ID) => (id ? (findRecord("departments", id)?.name ?? "") : "");
const facilityName = (id: ID) => findRecord("facilities", id)?.name ?? "";

export interface RosterCell {
  date: string;
  shifts: Shift[];
  onLeave: boolean;
  onCall: boolean;
  /** The worst problem in this cell, if any */
  severity?: "block" | "warn";
}

/** Only what the grid needs: no phone, email, address or licence number (minimum access) */
export type RosterPerson = Pick<Practitioner, "id" | "role" | "departmentId" | "facilityIds" | "employmentStatus">;

export interface RosterRow {
  practitioner: RosterPerson;
  name: string;
  roleLabel: string;
  departmentName: string;
  facilityName: string;
  cells: RosterCell[];
  shiftCount: number;
}

export interface RosterWeek {
  can: { edit: boolean; approve: boolean };
  /** People this user may put on the rota; undefined means everyone shown (HR and admins) */
  myTeam?: ID[];
  monday: string;
  days: string[];
  rows: RosterRow[];
  conflicts: RosterConflict[];
  departments: { id: ID; name: string; facilityId: ID }[];
  totals: { shifts: number; blocks: number; warnings: number; swapsWaiting: number; onCallGaps: number };
}

/** Nights in the week (from today on) with no one on call, per facility. */
function onCallGaps(ids: ID[], days: string[], slots: OnCallSlot[]): { facilityId: ID; date: string }[] {
  const today = lagosDate();
  return ids.flatMap((facilityId) =>
    days.filter((d) => d >= today && !slots.some((o) => o.facilityId === facilityId && lagosDate(o.start) <= d && d < lagosDate(o.end))).map((date) => ({ facilityId, date })),
  );
}

/** The weekly grid: one row per person, one cell per day. */
export function getRosterWeek(scope: FacilityScope, monday: string): RosterWeek {
  const user = assertCan("roster", "view");
  const ids = resolveScope(scope);
  const days = weekDates(monday);
  const from = days[0];
  const to = days[6];
  const shifts = getShifts({ scope, from, to });
  const slots = getOnCall({ scope, from: addDays(from, -1), to });
  const conflicts = getRosterConflicts({ scope, from, to });
  const rostered = new Set(shifts.map((s) => s.practitionerId));
  // A senior or head (for example a Matron) can only rota their own team
  const team = teamIds(user, "roster");
  const people = activeOnly(listRecords("practitioners")).filter(
    (p) => p.facilityIds.some((f) => ids.includes(f)) && isRosterable(p) && (p.employmentStatus === "active" || p.employmentStatus === "on-leave" || rostered.has(p.id)),
  );

  // Surname order first; the stable sort below then groups by facility, department and role
  const bySurname = [...people].sort((a, b) => a.name.family.localeCompare(b.name.family));
  const rows: RosterRow[] = bySurname.map((p) => {
    const mine = shifts.filter((s) => s.practitionerId === p.id);
    const myConflicts = conflicts.filter((c) => c.practitionerId === p.id);
    return {
      practitioner: { id: p.id, role: p.role, departmentId: p.departmentId, facilityIds: p.facilityIds, employmentStatus: p.employmentStatus },
      name: staffName(p),
      roleLabel: ROLE_LABELS[p.role],
      departmentName: departmentName(p.departmentId),
      facilityName: facilityName(p.facilityIds.find((f) => ids.includes(f)) ?? p.facilityIds[0]),
      shiftCount: mine.length,
      cells: days.map((date) => {
        const dayShifts = mine.filter((s) => s.date === date);
        // Weekly warnings ("too many shifts") are not tied to one day, so they show in the list only
        const here = myConflicts.filter((c) => c.kind !== "too-many" && c.shiftIds.some((id) => dayShifts.some((s) => s.id === id)));
        return {
          date,
          shifts: dayShifts,
          onLeave: isOnLeave(p.id, date),
          onCall: slots.some((o) => o.practitionerId === p.id && lagosDate(o.start) === date),
          severity: here.some((c) => c.severity === "block") ? "block" : here.length ? "warn" : undefined,
        };
      }),
    };
  });
  // Group by facility, then department, then role, then surname
  rows.sort((a, b) => a.facilityName.localeCompare(b.facilityName) || a.departmentName.localeCompare(b.departmentName) || a.roleLabel.localeCompare(b.roleLabel));

  const swaps = getSwapRequests(scope);
  return {
    can: { edit: can(user, "roster", "create"), approve: can(user, "roster", "approve") },
    myTeam: team ? [...team] : undefined,
    monday,
    days,
    rows,
    conflicts: conflicts.sort((a, b) => (a.severity === b.severity ? a.date.localeCompare(b.date) : a.severity === "block" ? -1 : 1)),
    departments: activeOnly(listRecords("departments"))
      .filter((d) => ids.includes(d.facilityId))
      .map((d) => ({ id: d.id, name: d.name, facilityId: d.facilityId }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    totals: {
      shifts: shifts.length,
      blocks: conflicts.filter((c) => c.severity === "block").length,
      warnings: conflicts.filter((c) => c.severity === "warn").length,
      swapsWaiting: swaps.filter((s) => s.swapStatus === "accepted").length,
      onCallGaps: onCallGaps(ids, days, slots).length,
    },
  };
}

export interface OnCallNight {
  date: string;
  facilityId: ID;
  facilityName: string;
  slots: { slot: OnCallSlot; name: string; roleLabel: string; cover: string; canRemove: boolean }[];
  gap: boolean;
}

export interface OnCallWeek {
  can: { edit: boolean };
  nights: OnCallNight[];
  /** Who can be put on call */
  candidates: { id: ID; name: string; roleLabel: string; specialty?: string; facilityIds: ID[] }[];
}

export function getOnCallWeek(scope: FacilityScope, monday: string): OnCallWeek {
  const user = assertCan("roster", "view");
  const ids = resolveScope(scope);
  const days = weekDates(monday);
  const slots = getOnCall({ scope, from: days[0], to: days[6] });
  const now = nowIso();
  const editor = can(user, "roster", "create");
  const onCallTeam = teamIds(user, "roster");
  return {
    can: { edit: editor },
    nights: days.flatMap((date) =>
      ids.map((facilityId) => {
        const here = slots.filter((o) => o.facilityId === facilityId && lagosDate(o.start) === date);
        return {
          date,
          facilityId,
          facilityName: facilityName(facilityId),
          gap: here.length === 0,
          slots: here.map((slot) => {
            const p = findRecord("practitioners", slot.practitionerId);
            return {
              slot,
              name: name(slot.practitionerId),
              roleLabel: p ? ROLE_LABELS[p.role] : "",
              cover: formatTime(slot.start) === ON_CALL_COVER["24h"].start ? ON_CALL_COVER["24h"].hours : ON_CALL_COVER.night.hours,
              canRemove: editor && slot.start > now,
            };
          }),
        };
      }),
    ),
    candidates: activeOnly(listRecords("practitioners"))
      .filter((p) => p.employmentStatus === "active" && isRosterable(p) && canBeOnCall(p) && p.facilityIds.some((f) => ids.includes(f)))
      .filter((p) => !onCallTeam || onCallTeam.has(p.id))
      .map((p) => ({ id: p.id, name: staffName(p), roleLabel: ROLE_LABELS[p.role], specialty: p.specialty, facilityIds: p.facilityIds }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}

export interface SwapRow {
  swap: ShiftSwapRequest;
  fromName: string;
  toName: string;
  shift?: Shift;
  shiftLabel: string;
  departmentName: string;
  decidedByName: string;
  /** What goes wrong if the colleague takes the shift */
  conflicts: RosterConflict[];
  can: { respond: boolean; cancel: boolean; decide: boolean };
}

/** Swap requests: all of them for roster managers, your own for everyone else. */
export function getSwapBoard(scope: FacilityScope): SwapRow[] {
  const user = assertCan("roster", "view");
  const manager = can(user, "roster", "approve");
  return getSwapRequests(scope).map((swap) => {
    const shift = findRecord("shifts", swap.shiftId);
    const open = swap.swapStatus === "pending" || swap.swapStatus === "accepted";
    const involved = swap.fromPractitionerId === user.id || swap.toPractitionerId === user.id;
    return {
      swap,
      fromName: name(swap.fromPractitionerId),
      toName: name(swap.toPractitionerId),
      shift,
      shiftLabel: shift ? `${SHIFT_HOURS[shift.shiftType].label} (${SHIFT_HOURS[shift.shiftType].start} to ${SHIFT_HOURS[shift.shiftType].end})` : "",
      departmentName: departmentName(shift?.departmentId),
      decidedByName: name(swap.decidedBy),
      conflicts: open ? swapConflicts(swap) : [],
      can: {
        respond: swap.swapStatus === "pending" && swap.toPractitionerId === user.id,
        cancel: open && swap.fromPractitionerId === user.id,
        decide: swap.swapStatus === "accepted" && manager && !involved,
      },
    };
  });
}

export interface MyShift {
  shift: Shift;
  departmentName: string;
  facilityName: string;
  /** A swap already open for this shift */
  openSwap?: ShiftSwapRequest;
  canSwap: boolean;
}

export interface MyRoster {
  shifts: MyShift[];
  onCall: { slot: OnCallSlot; facilityName: string }[];
}

/** My shifts and on-call for the next three weeks. */
export function getMyRoster(): MyRoster {
  const user = assertCan("roster", "view");
  const today = lagosDate();
  const until = addDays(today, 21);
  const swaps = activeOnly(listRecords("swapRequests")).filter((s) => s.swapStatus === "pending" || s.swapStatus === "accepted");
  return {
    shifts: activeOnly(listRecords("shifts"))
      .filter((s) => s.practitionerId === user.id && s.date >= today && s.date <= until)
      .sort((a, b) => a.date.localeCompare(b.date) || a.shiftType.localeCompare(b.shiftType))
      .map((shift) => {
        const openSwap = swaps.find((s) => s.shiftId === shift.id);
        return { shift, departmentName: departmentName(shift.departmentId), facilityName: facilityName(shift.facilityId), openSwap, canSwap: !openSwap && shift.date > today };
      }),
    onCall: activeOnly(listRecords("onCallSlots"))
      .filter((o) => o.practitionerId === user.id && lagosDate(o.end) >= today && lagosDate(o.start) <= until)
      .sort((a, b) => a.start.localeCompare(b.start))
      .map((slot) => ({ slot, facilityName: facilityName(slot.facilityId) })),
  };
}
