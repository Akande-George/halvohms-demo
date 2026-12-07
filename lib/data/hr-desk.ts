/**
 * Ready-to-show data for the HR pages: the staff directory with licence and
 * leave status, leave requests to decide, one staff profile, and each
 * person's own leave and attendance. Actions are in hr.ts and staff-admin.ts.
 */
import type { AttendanceRecord, FacilityScope, ID, LeaveRequest, Practitioner } from "@/lib/types";
import { can, REGULATOR_BY_ROLE, ROLE_LABELS } from "@/lib/permissions";
import { daysUntil, lagosDate } from "@/lib/utils/time";
import { assertCan, assertFacilityAccess, resolveScope } from "./access";
import { logAudit } from "./audit";
import { NotFoundError } from "./errors";
import { getAttendanceBoard, getLeaveBalances, getLeaveRequests, getMyAttendance, getMyAttendanceToday, leaveOn, workingDays, type DayStatus, type LeaveBalance } from "./hr";
import { activeOnly, findRecord, listRecords } from "./records";
import { staffName } from "./staff";
import { assertManages, teamIds } from "./teams";

export type LicenceState = "none" | "ok" | "expiring" | "expired" | "missing";

export interface StaffRow {
  practitioner: Practitioner;
  name: string;
  roleLabel: string;
  departmentName: string;
  facilityNames: string[];
  licenceState: LicenceState;
  /** Days until the licence expires (negative = expired) */
  licenceDaysLeft?: number;
  onLeaveToday: boolean;
  today: DayStatus;
}

export interface LeaveRow {
  leave: LeaveRequest;
  name: string;
  roleLabel: string;
  departmentName: string;
  /** Working days (Monday to Friday) */
  days: number;
  /** Days of that leave type left this year (pending requests already taken off) */
  left: number;
  /** Others in the same department already off on some of these days */
  overlapping: string[];
  decidedByName: string;
}

const departmentName = (id?: ID) => (id ? (findRecord("departments", id)?.name ?? "") : "");
const facilityName = (id: ID) => findRecord("facilities", id)?.name ?? "";
const person = (id?: ID) => {
  const p = id ? findRecord("practitioners", id) : undefined;
  return p ? staffName(p) : "";
};

/** Licence state: clinicians must hold one; alert 90 days before expiry. */
function licenceOf(p: Practitioner): { state: LicenceState; daysLeft?: number } {
  if (!REGULATOR_BY_ROLE[p.role]) return { state: "none" };
  if (!p.licence) return { state: "missing" };
  const daysLeft = daysUntil(p.licence.expiryDate);
  return { state: daysLeft < 0 ? "expired" : daysLeft <= 90 ? "expiring" : "ok", daysLeft };
}

function staffRow(p: Practitioner, today: DayStatus): StaffRow {
  const licence = licenceOf(p);
  return {
    practitioner: p,
    name: staffName(p),
    roleLabel: ROLE_LABELS[p.role],
    departmentName: departmentName(p.departmentId),
    facilityNames: p.facilityIds.map(facilityName),
    licenceState: licence.state,
    licenceDaysLeft: licence.daysLeft,
    onLeaveToday: !!leaveOn(p.id, lagosDate()),
    today,
  };
}

function leaveRow(l: LeaveRequest, all: LeaveRequest[]): LeaveRow {
  const p = findRecord("practitioners", l.practitionerId);
  const balance = getLeaveBalances(l.practitionerId, l.startDate.slice(0, 4)).find((b) => b.leaveType === l.leaveType)!;
  const overlapping = all
    .filter((o) => o.id !== l.id && o.leaveStatus === "approved" && o.startDate <= l.endDate && l.startDate <= o.endDate)
    .map((o) => findRecord("practitioners", o.practitionerId))
    .filter((o): o is Practitioner => !!o && !!p && o.id !== p.id && o.departmentId === p.departmentId)
    .map(staffName);
  return {
    leave: l,
    name: p ? staffName(p) : "",
    roleLabel: p ? p.title : "",
    departmentName: departmentName(p?.departmentId),
    days: workingDays(l.startDate, l.endDate),
    left: balance.left,
    overlapping,
    decidedByName: person(l.decidedBy),
  };
}

export interface HrDesk {
  can: { editStaff: boolean; decideLeave: boolean; correctAttendance: boolean };
  staff: StaffRow[];
  leave: LeaveRow[];
  totals: { staff: number; onLeaveToday: number; pendingLeave: number; licencesExpired: number; licencesExpiring: number; inToday: number; lateToday: number; absentToday: number };
}

/** The HR page: everyone at the facilities in view, and the leave requests there. */
export function getHrDesk(scope: FacilityScope): HrDesk {
  const user = assertCan("hr", "view");
  const ids = resolveScope(scope);
  // A head (for example a Matron) sees only their own team
  const team = teamIds(user, "hr");
  const board = new Map(getAttendanceBoard(scope).filter((r) => !team || team.has(r.practitioner.id)).map((r) => [r.practitioner.id, r.status]));
  const staff = activeOnly(listRecords("practitioners"))
    .filter((p) => p.role !== "hmo-rep" && p.facilityIds.some((f) => ids.includes(f)))
    .filter((p) => !team || team.has(p.id))
    .sort((a, b) => a.name.family.localeCompare(b.name.family))
    .map((p) => staffRow(p, board.get(p.id) ?? "not-in"));
  const allLeave = activeOnly(listRecords("leaveRequests"));
  const leave = getLeaveRequests({ scope })
    .filter((l) => l.leaveStatus !== "cancelled")
    .map((l) => leaveRow(l, allLeave));
  const working = staff.filter((s) => s.practitioner.employmentStatus !== "exited");
  const status = [...board.values()];
  return {
    can: { editStaff: can(user, "hr", "update"), decideLeave: can(user, "leave", "approve"), correctAttendance: can(user, "hr", "update") },
    staff,
    leave,
    totals: {
      staff: working.length,
      onLeaveToday: working.filter((s) => s.onLeaveToday).length,
      pendingLeave: leave.filter((l) => l.leave.leaveStatus === "pending").length,
      licencesExpired: working.filter((s) => s.licenceState === "expired" || s.licenceState === "missing").length,
      licencesExpiring: working.filter((s) => s.licenceState === "expiring").length,
      inToday: status.filter((s) => s === "present" || s === "late").length,
      lateToday: status.filter((s) => s === "late").length,
      absentToday: status.filter((s) => s === "absent").length,
    },
  };
}

export interface StaffProfile extends StaffRow {
  balances: LeaveBalance[];
  leave: LeaveRow[];
  attendance: AttendanceRecord[];
  can: { edit: boolean };
}

/** One staff member's record, leave and recent attendance. Opening it is audited. */
export function getStaffProfile(id: ID): StaffProfile {
  const user = assertCan("hr", "view");
  const p = findRecord("practitioners", id);
  if (!p || p.role === "hmo-rep") throw new NotFoundError("Staff member", id);
  assertManages(user, p, "hr");
  if (!p.facilityIds.some((f) => user.facilityIds.includes(f))) assertFacilityAccess(user, p.facilityIds[0], "That staff member");
  logAudit({ action: "read", resourceType: "Practitioner", resourceId: id, facilityId: p.facilityIds[0], summary: `Opened staff record of ${staffName(p)}` });
  const today = getAttendanceBoard(p.facilityIds[0]).find((r) => r.practitioner.id === p.id)?.status ?? "not-in";
  const allLeave = activeOnly(listRecords("leaveRequests"));
  return {
    ...staffRow(p, today),
    balances: getLeaveBalances(p.id),
    leave: allLeave
      .filter((l) => l.practitionerId === p.id)
      .sort((a, b) => b.startDate.localeCompare(a.startDate))
      .map((l) => leaveRow(l, allLeave)),
    attendance: activeOnly(listRecords("attendance"))
      .filter((a) => a.practitionerId === p.id)
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 14),
    can: { edit: can(user, "hr", "update") },
  };
}

export interface MyHr {
  name: string;
  balances: LeaveBalance[];
  requests: LeaveRow[];
  today?: AttendanceRecord;
  onLeaveToday?: LeaveRequest;
  recent: AttendanceRecord[];
  /** Licence on file, for clinicians */
  licenceState: LicenceState;
  licenceDaysLeft?: number;
  licenceExpiry?: string;
}

/** "My leave and attendance": any staff member's own page. */
export function getMyHr(): MyHr {
  const user = assertCan("leave", "view");
  const allLeave = activeOnly(listRecords("leaveRequests"));
  const licence = licenceOf(user);
  return {
    name: staffName(user),
    balances: getLeaveBalances(user.id),
    requests: allLeave
      .filter((l) => l.practitionerId === user.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((l) => leaveRow(l, allLeave)),
    today: getMyAttendanceToday(),
    onLeaveToday: leaveOn(user.id, lagosDate()),
    recent: getMyAttendance(10),
    licenceState: licence.state,
    licenceDaysLeft: licence.daysLeft,
    licenceExpiry: user.licence?.expiryDate,
  };
}
