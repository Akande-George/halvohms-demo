/** Words and colours for leave, attendance, licences and employment. */
import type { Tone } from "@/components/atoms/status-badge";
import type { DayStatus, LicenceState } from "@/lib/data";
import type { LeaveRequest, LeaveType, Practitioner } from "@/lib/types";

export const LEAVE_TYPE: Record<LeaveType, string> = {
  annual: "Annual",
  sick: "Sick",
  study: "Study",
  compassionate: "Compassionate",
  maternity: "Maternity",
};

export const LEAVE_STATUS: Record<LeaveRequest["leaveStatus"], { label: string; tone: Tone }> = {
  pending: { label: "Waiting for HR", tone: "warn" },
  approved: { label: "Approved", tone: "ok" },
  rejected: { label: "Rejected", tone: "danger" },
  cancelled: { label: "Withdrawn", tone: "neutral" },
};

export const DAY_STATUS: Record<DayStatus, { label: string; tone: Tone }> = {
  present: { label: "Present", tone: "ok" },
  late: { label: "Late", tone: "warn" },
  absent: { label: "Absent", tone: "danger" },
  "on-leave": { label: "On leave", tone: "info" },
  "not-in": { label: "Not clocked in", tone: "neutral" },
};

export const LICENCE_STATE: Record<LicenceState, { label: string; tone: Tone }> = {
  none: { label: "Not needed", tone: "neutral" },
  ok: { label: "Valid", tone: "ok" },
  expiring: { label: "Expiring soon", tone: "warn" },
  expired: { label: "Expired", tone: "danger" },
  missing: { label: "No licence on file", tone: "danger" },
};

export const EMPLOYMENT: Record<Practitioner["employmentStatus"], { label: string; tone: Tone }> = {
  active: { label: "Active", tone: "ok" },
  "on-leave": { label: "On long leave", tone: "info" },
  suspended: { label: "Suspended", tone: "danger" },
  exited: { label: "Left", tone: "neutral" },
};

/** "Expires in 20 days" / "Expired 10 days ago" */
export function licenceWhen(daysLeft?: number): string {
  if (daysLeft === undefined) return "";
  if (daysLeft < 0) return `Expired ${-daysLeft} day${daysLeft === -1 ? "" : "s"} ago`;
  if (daysLeft === 0) return "Expires today";
  return `Expires in ${daysLeft} day${daysLeft === 1 ? "" : "s"}`;
}
