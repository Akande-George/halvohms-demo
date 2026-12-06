/**
 * HR: leave requests and approval, attendance (clock in and out).
 * Staff profiles and licence alerts are in staff.ts.
 */
import type { AttendanceRecord, FacilityScope, ID, LeaveRequest } from "@/lib/types";
import { lagosDate, lagosToIso, nowIso } from "@/lib/utils/time";
import { assertCan, requireFacility, resolveScope } from "./access";
import { logAudit } from "./audit";
import { NotFoundError, RuleError } from "./errors";
import { activeOnly, findRecord, insertRecord, listRecords, updateRecord } from "./records";
import { leaveRequestSchema, type LeaveRequestInput } from "./schemas";
import { requireUser } from "./session";

/** Staff after this local time count as late. */
const LATE_AFTER = "08:15";

export function getLeaveRequests(filter: { scope?: FacilityScope; status?: LeaveRequest["leaveStatus"]; mine?: boolean } = {}): LeaveRequest[] {
  const user = assertCan("leave", "view");
  const ids = resolveScope(filter.scope);
  return activeOnly(listRecords("leaveRequests"))
    .filter((l) => (filter.mine ? l.practitionerId === user.id : ids.includes(l.facilityId)))
    .filter((l) => !filter.status || l.leaveStatus === filter.status)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** The signed-in staff member asks for leave. */
export function requestLeave(input: LeaveRequestInput, facilityId?: ID): LeaveRequest {
  const user = assertCan("leave", "create");
  const data = leaveRequestSchema.parse(input);
  const overlap = activeOnly(listRecords("leaveRequests")).some(
    (l) => l.practitionerId === user.id && l.leaveStatus !== "rejected" && l.startDate <= data.endDate && data.startDate <= l.endDate,
  );
  if (overlap) throw new RuleError("You already have leave booked in those dates.");
  return insertRecord("leaveRequests", { facilityId: requireFacility(facilityId ?? user.facilityIds[0]), practitionerId: user.id, ...data, leaveStatus: "pending" }, user.id, "lv");
}

/** HR or a manager approves or rejects. Nobody approves their own leave. */
export function decideLeave(id: ID, approve: boolean): LeaveRequest {
  const user = assertCan("leave", "approve");
  const leave = findRecord("leaveRequests", id);
  if (!leave) throw new NotFoundError("Leave request", id);
  if (leave.practitionerId === user.id) throw new RuleError("You cannot approve your own leave.");
  if (leave.leaveStatus !== "pending") throw new RuleError("This request has already been decided.");
  const updated = updateRecord("leaveRequests", id, { leaveStatus: approve ? "approved" : "rejected", decidedBy: user.id }, user.id);
  logAudit({ action: "status-change", resourceType: "LeaveRequest", resourceId: id, facilityId: leave.facilityId, summary: `Leave ${approve ? "approved" : "rejected"}` });
  return updated;
}

/** Is this person on approved leave on this date? (Used by the roster conflict check.) */
export function isOnLeave(practitionerId: ID, date: string): boolean {
  return activeOnly(listRecords("leaveRequests")).some((l) => l.practitionerId === practitionerId && l.leaveStatus === "approved" && l.startDate <= date && date <= l.endDate);
}

// ─── Attendance ─────────────────────────────────────────────────────────

export function getAttendance(filter: { scope?: FacilityScope; date?: string; practitionerId?: ID } = {}): AttendanceRecord[] {
  assertCan("hr", "view");
  const ids = resolveScope(filter.scope);
  return activeOnly(listRecords("attendance"))
    .filter((a) => ids.includes(a.facilityId))
    .filter((a) => !filter.date || a.date === filter.date)
    .filter((a) => !filter.practitionerId || a.practitionerId === filter.practitionerId)
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** My attendance today (any signed-in staff member). */
export function getMyAttendanceToday(): AttendanceRecord | undefined {
  const user = requireUser();
  const today = lagosDate();
  return activeOnly(listRecords("attendance")).find((a) => a.practitionerId === user.id && a.date === today);
}

export function clockIn(facilityId?: ID): AttendanceRecord {
  const user = requireUser();
  if (getMyAttendanceToday()) throw new RuleError("You have already clocked in today.");
  const now = nowIso();
  const today = lagosDate();
  const late = now > lagosToIso(today, LATE_AFTER);
  return insertRecord(
    "attendance",
    { facilityId: requireFacility(facilityId ?? user.facilityIds[0]), practitionerId: user.id, date: today, clockIn: now, attendanceStatus: late ? "late" : "present" },
    user.id,
    "att",
  );
}

export function clockOut(): AttendanceRecord {
  const user = requireUser();
  const record = getMyAttendanceToday();
  if (!record?.clockIn) throw new RuleError("Clock in first.");
  if (record.clockOut) throw new RuleError("You have already clocked out.");
  return updateRecord("attendance", record.id, { clockOut: nowIso() }, user.id);
}
