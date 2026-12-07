/**
 * HR: leave (balances, requests, approval) and attendance (clock in and
 * out, the day board, corrections). Staff profiles and licences are in
 * staff.ts and staff-admin.ts.
 */
import type { AttendanceRecord, FacilityScope, ID, ISODate, LeaveRequest, LeaveType, Practitioner } from "@/lib/types";
import { can } from "@/lib/permissions";
import { lagosDate, lagosToIso, nowIso } from "@/lib/utils/time";
import { assertCan, assertFacilityAccess, requireFacility, resolveScope } from "./access";
import { logAudit } from "./audit";
import { NotFoundError, PermissionError, RuleError } from "./errors";
import { activeOnly, findRecord, insertRecord, listRecords, updateRecord } from "./records";
import {
  attendanceCorrectionSchema,
  leaveDecisionSchema,
  leaveRequestSchema,
  type AttendanceCorrectionInput,
  type LeaveDecisionInput,
  type LeaveRequestInput,
} from "./schemas";
import { requireUser } from "./session";
import { staffName } from "./staff";
import { managesStaff, teamIds } from "./teams";

/** Staff who clock in after this local time count as late. */
const LATE_AFTER = "08:15";

/** Working days allowed per calendar year, by leave type (demo policy). */
export const LEAVE_ENTITLEMENT: Record<LeaveType, number> = {
  annual: 21,
  sick: 12,
  study: 10,
  compassionate: 5,
  // 16 weeks, as in the Federal Government's maternity leave policy
  maternity: 80,
};

/** Monday to Friday between two dates, both included. */
export function workingDays(start: ISODate, end: ISODate): number {
  let count = 0;
  const day = new Date(`${start}T12:00:00Z`);
  const last = new Date(`${end}T12:00:00Z`);
  while (day <= last) {
    const weekday = day.getUTCDay();
    if (weekday !== 0 && weekday !== 6) count += 1;
    day.setUTCDate(day.getUTCDate() + 1);
  }
  return count;
}

export interface LeaveBalance {
  leaveType: LeaveType;
  entitlement: number;
  /** Approved working days this year */
  used: number;
  /** Waiting for a decision */
  pending: number;
  left: number;
}

/** How much of each leave type someone has used and has left this year. */
export function getLeaveBalances(practitionerId: ID, year = lagosDate().slice(0, 4)): LeaveBalance[] {
  const mine = activeOnly(listRecords("leaveRequests")).filter((l) => l.practitionerId === practitionerId && l.startDate.startsWith(year));
  return (Object.keys(LEAVE_ENTITLEMENT) as LeaveType[]).map((leaveType) => {
    const sum = (status: LeaveRequest["leaveStatus"]) => mine.filter((l) => l.leaveType === leaveType && l.leaveStatus === status).reduce((t, l) => t + workingDays(l.startDate, l.endDate), 0);
    const used = sum("approved");
    const pending = sum("pending");
    const entitlement = LEAVE_ENTITLEMENT[leaveType];
    return { leaveType, entitlement, used, pending, left: Math.max(0, entitlement - used - pending) };
  });
}

// ─── Leave ──────────────────────────────────────────────────────────────

export function getLeaveRequests(filter: { scope?: FacilityScope; status?: LeaveRequest["leaveStatus"]; mine?: boolean } = {}): LeaveRequest[] {
  const user = assertCan("leave", "view");
  // Staff who cannot approve leave only ever see their own requests
  const mine = filter.mine || !can(user, "leave", "approve");
  const ids = resolveScope(filter.scope);
  const team = mine ? null : teamIds(user, "leave");
  return activeOnly(listRecords("leaveRequests"))
    // Heads see their own team only; HR and admins see everyone at their facilities
    .filter((l) => (mine ? l.practitionerId === user.id : ids.includes(l.facilityId) && (!team || team.has(l.practitionerId) || l.practitionerId === user.id)))
    .filter((l) => !filter.status || l.leaveStatus === filter.status)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/**
 * The signed-in staff member asks for leave. Sick leave can be backdated a
 * week (it is often recorded on return); other leave starts today or later.
 * The request must fit in what is left of that leave type this year.
 */
export function requestLeave(input: LeaveRequestInput, facilityId?: ID): LeaveRequest {
  const user = assertCan("leave", "create");
  const data = leaveRequestSchema.parse(input);
  const today = lagosDate();
  const earliest = data.leaveType === "sick" ? lagosDate(new Date(Date.now() - 7 * 86_400_000)) : today;
  if (data.startDate < earliest) throw new RuleError(data.leaveType === "sick" ? "Sick leave can only be backdated by 7 days." : "Leave cannot start in the past.");
  if (data.startDate.slice(0, 4) !== data.endDate.slice(0, 4)) throw new RuleError("Split leave that crosses into next year into two requests.");
  const days = workingDays(data.startDate, data.endDate);
  if (days === 0) throw new RuleError("Those dates are a weekend. Choose at least one working day.");
  const overlap = activeOnly(listRecords("leaveRequests")).some(
    (l) => l.practitionerId === user.id && (l.leaveStatus === "pending" || l.leaveStatus === "approved") && l.startDate <= data.endDate && data.startDate <= l.endDate,
  );
  if (overlap) throw new RuleError("You already have leave booked in those dates.");
  const balance = getLeaveBalances(user.id, data.startDate.slice(0, 4)).find((b) => b.leaveType === data.leaveType)!;
  if (days > balance.left) throw new RuleError(`That is ${days} working days, but you have ${balance.left} days of ${data.leaveType} leave left this year.`);
  const leave = insertRecord("leaveRequests", { facilityId: requireFacility(facilityId ?? user.facilityIds[0]), practitionerId: user.id, ...data, leaveStatus: "pending" }, user.id, "lv");
  logAudit({ action: "create", resourceType: "LeaveRequest", resourceId: leave.id, facilityId: leave.facilityId, summary: `${days} working days of ${data.leaveType} leave requested` });
  return leave;
}

/** HR or a manager approves or rejects (with a reason). Nobody decides their own leave. */
export function decideLeave(id: ID, input: LeaveDecisionInput): LeaveRequest {
  const user = assertCan("leave", "approve");
  const { approve, note } = leaveDecisionSchema.parse(input);
  const leave = findRecord("leaveRequests", id);
  if (!leave) throw new NotFoundError("Leave request", id);
  assertFacilityAccess(user, leave.facilityId, "That leave request");
  if (leave.practitionerId === user.id) throw new RuleError("You cannot approve or reject your own leave.");
  const person = findRecord("practitioners", leave.practitionerId);
  if (!person || !managesStaff(user, person, "leave")) throw new PermissionError("You can only decide leave for your own team.");
  if (leave.leaveStatus !== "pending") throw new RuleError("This request has already been decided.");
  const updated = updateRecord("leaveRequests", id, { leaveStatus: approve ? "approved" : "rejected", decidedBy: user.id, decidedAt: nowIso(), decisionNote: approve ? undefined : note }, user.id);
  logAudit({ action: "status-change", resourceType: "LeaveRequest", resourceId: id, facilityId: leave.facilityId, reason: approve ? undefined : note, summary: `Leave ${approve ? "approved" : "rejected"}` });
  return updated;
}

/** Withdraw your own request before it is decided. It stays on record as cancelled. */
export function cancelLeave(id: ID): LeaveRequest {
  const user = requireUser();
  const leave = findRecord("leaveRequests", id);
  if (!leave) throw new NotFoundError("Leave request", id);
  if (leave.practitionerId !== user.id) throw new RuleError("You can only withdraw your own leave request.");
  if (leave.leaveStatus !== "pending") throw new RuleError("Only requests still waiting for a decision can be withdrawn. Ask HR to change approved leave.");
  const updated = updateRecord("leaveRequests", id, { leaveStatus: "cancelled" }, user.id);
  logAudit({ action: "status-change", resourceType: "LeaveRequest", resourceId: id, facilityId: leave.facilityId, summary: "Leave request withdrawn" });
  return updated;
}

/** The approved leave covering this date, if any. */
export function leaveOn(practitionerId: ID, date: string): LeaveRequest | undefined {
  return activeOnly(listRecords("leaveRequests")).find((l) => l.practitionerId === practitionerId && l.leaveStatus === "approved" && l.startDate <= date && date <= l.endDate);
}

/** Is this person on approved leave on this date? (Used by the roster conflict check.) */
export function isOnLeave(practitionerId: ID, date: string): boolean {
  return !!leaveOn(practitionerId, date);
}

// ─── Attendance ─────────────────────────────────────────────────────────

export function getAttendance(filter: { scope?: FacilityScope; date?: string; practitionerId?: ID } = {}): AttendanceRecord[] {
  const user = assertCan("hr", "view");
  const ids = resolveScope(filter.scope);
  // A head sees attendance for their own team only
  const team = teamIds(user, "hr");
  return activeOnly(listRecords("attendance"))
    .filter((a) => ids.includes(a.facilityId) && (!team || team.has(a.practitionerId)))
    .filter((a) => !filter.date || a.date === filter.date)
    .filter((a) => !filter.practitionerId || a.practitionerId === filter.practitionerId)
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** A staff member's own attendance on a day (default today). */
function attendanceOf(practitionerId: ID, date: string): AttendanceRecord | undefined {
  return activeOnly(listRecords("attendance")).find((a) => a.practitionerId === practitionerId && a.date === date);
}

/** My attendance today (any signed-in staff member). */
export function getMyAttendanceToday(): AttendanceRecord | undefined {
  return attendanceOf(requireUser().id, lagosDate());
}

/** My last few days of attendance, newest first. */
export function getMyAttendance(limit = 14): AttendanceRecord[] {
  const user = requireUser();
  return activeOnly(listRecords("attendance"))
    .filter((a) => a.practitionerId === user.id)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, limit);
}

export function clockIn(facilityId?: ID): AttendanceRecord {
  const user = requireUser();
  const today = lagosDate();
  if (getMyAttendanceToday()) throw new RuleError("You have already clocked in today.");
  if (leaveOn(user.id, today)) throw new RuleError("You are on approved leave today. Ask HR to end your leave early if you are back.");
  const facility = requireFacility(facilityId ?? user.facilityIds[0]);
  const now = nowIso();
  const late = now > lagosToIso(today, LATE_AFTER);
  const record = insertRecord("attendance", { facilityId: facility, practitionerId: user.id, date: today, clockIn: now, attendanceStatus: late ? "late" : "present" }, user.id, "att");
  logAudit({ action: "create", resourceType: "AttendanceRecord", resourceId: record.id, facilityId: facility, summary: `Clocked in${late ? " (late)" : ""}` });
  return record;
}

export function clockOut(): AttendanceRecord {
  const user = requireUser();
  const record = getMyAttendanceToday();
  if (!record?.clockIn) throw new RuleError("Clock in first.");
  if (record.clockOut) throw new RuleError("You have already clocked out.");
  const updated = updateRecord("attendance", record.id, { clockOut: nowIso() }, user.id);
  logAudit({ action: "update", resourceType: "AttendanceRecord", resourceId: record.id, facilityId: record.facilityId, summary: "Clocked out" });
  return updated;
}

export type DayStatus = AttendanceRecord["attendanceStatus"] | "not-in";

export interface AttendanceRow {
  practitioner: Practitioner;
  name: string;
  departmentName: string;
  status: DayStatus;
  record?: AttendanceRecord;
}

/**
 * Everyone at the facilities in view on one day: present, late, absent, on
 * leave, or (today only) not clocked in yet. Days with no record count as
 * absent unless the person was on approved leave.
 */
export function getAttendanceBoard(scope: FacilityScope, date: string = lagosDate()): AttendanceRow[] {
  const user = assertCan("hr", "view");
  const ids = resolveScope(scope);
  const today = lagosDate();
  if (date > today) throw new RuleError("Attendance is only kept for today and earlier.");
  const team = teamIds(user, "hr");
  return activeOnly(listRecords("practitioners"))
    .filter((p) => p.role !== "hmo-rep" && p.role !== "group-super-admin" && p.employmentStatus !== "exited")
    .filter((p) => !team || team.has(p.id))
    .filter((p) => ids.includes(p.facilityIds[0]) && p.hireDate <= date)
    .map((p) => {
      const record = attendanceOf(p.id, date);
      const status: DayStatus = record?.attendanceStatus ?? (leaveOn(p.id, date) ? "on-leave" : date === today ? "not-in" : "absent");
      return { practitioner: p, name: staffName(p), departmentName: p.departmentId ? (findRecord("departments", p.departmentId)?.name ?? "") : "", status, record };
    })
    .sort((a, b) => a.practitioner.name.family.localeCompare(b.practitioner.name.family));
}

/**
 * HR corrects a day, e.g. a forgotten clock-in confirmed by the ward
 * manager. The reason is kept on the record and in the audit log.
 */
export function correctAttendance(practitionerId: ID, date: string, input: AttendanceCorrectionInput): AttendanceRecord {
  const user = assertCan("hr", "update");
  const { status, note } = attendanceCorrectionSchema.parse(input);
  const staff = findRecord("practitioners", practitionerId);
  if (!staff) throw new NotFoundError("Staff member", practitionerId);
  // Like leave and employment status: nobody signs off their own record
  if (practitionerId === user.id) throw new RuleError("You cannot correct your own attendance. Ask another HR officer.");
  assertFacilityAccess(user, staff.facilityIds[0], "That staff member");
  if (date > lagosDate()) throw new RuleError("You cannot record attendance for a future day.");
  if (leaveOn(practitionerId, date)) throw new RuleError(`${staffName(staff)} was on approved leave that day.`);
  const existing = attendanceOf(practitionerId, date);
  const record = existing
    ? updateRecord("attendance", existing.id, { attendanceStatus: status, correctionNote: note }, user.id)
    : insertRecord("attendance", { facilityId: staff.facilityIds[0], practitionerId, date, attendanceStatus: status, correctionNote: note }, user.id, "att");
  logAudit({ action: "update", resourceType: "AttendanceRecord", resourceId: record.id, facilityId: record.facilityId, reason: note, summary: `Attendance for ${staffName(staff)} on ${date} set to ${status}` });
  return record;
}
