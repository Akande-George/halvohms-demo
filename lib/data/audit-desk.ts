/**
 * The audit log viewer: who did what, where and when. Patients are shown by
 * their group ID (MPI), not by name, so the log itself shares the minimum.
 */
import type { AuditAction, AuditEvent, FacilityScope, ID } from "@/lib/types";
import { can, ROLE_LABELS } from "@/lib/permissions";
import { assertCan } from "./access";
import { getAuditEvents, logAudit, type AuditFilter } from "./audit";
import { findRecord, listRecords } from "./records";
import { staffName } from "./staff";

export interface AuditRow {
  event: AuditEvent;
  userName: string;
  roleLabel: string;
  facilityName: string;
  /** Group patient ID, when the event is about a patient */
  patientMpi?: string;
}

export interface AuditDesk {
  rows: AuditRow[];
  /** More events match than are shown */
  more: boolean;
  total: number;
  breakGlassCount: number;
  users: { id: ID; name: string }[];
  resourceTypes: string[];
  canExport: boolean;
}

export interface AuditDeskFilter {
  scope?: FacilityScope;
  userId?: ID;
  action?: AuditAction;
  resourceType?: string;
  breakGlassOnly?: boolean;
  /** Plain dates (Lagos), inclusive */
  from?: string;
  to?: string;
  /** Free text: summary, reason or patient ID */
  search?: string;
  limit: number;
}

function toRow(event: AuditEvent): AuditRow {
  const user = findRecord("practitioners", event.userId);
  const facility = event.facilityId ? findRecord("facilities", event.facilityId) : undefined;
  const patient = event.patientId ? findRecord("patients", event.patientId) : undefined;
  return {
    event,
    userName: user ? staffName(user) : event.userId,
    roleLabel: ROLE_LABELS[event.role] ?? event.role,
    facilityName: facility?.name ?? "Group",
    patientMpi: patient?.mpiId,
  };
}

function matching(filter: AuditDeskFilter): AuditRow[] {
  const base: AuditFilter = {
    scope: filter.scope,
    userId: filter.userId,
    action: filter.action,
    resourceType: filter.resourceType,
    breakGlassOnly: filter.breakGlassOnly,
    // Lagos is UTC+1 all year, so midnight in Lagos is 23:00 UTC the day before
    since: filter.from ? new Date(`${filter.from}T00:00:00+01:00`).toISOString() : undefined,
    until: filter.to ? new Date(Date.parse(`${filter.to}T00:00:00+01:00`) + 86_400_000).toISOString() : undefined,
    limit: 100_000,
  };
  const q = filter.search?.trim().toLowerCase();
  return getAuditEvents(base)
    .map(toRow)
    .filter((r) => !q || r.event.summary.toLowerCase().includes(q) || (r.event.reason ?? "").toLowerCase().includes(q) || (r.patientMpi ?? "").toLowerCase().includes(q) || r.userName.toLowerCase().includes(q));
}

export function getAuditDesk(filter: AuditDeskFilter): AuditDesk {
  const user = assertCan("audit-log", "view");
  const rows = matching(filter);
  const everyone = getAuditEvents({ scope: filter.scope, limit: 100_000 });
  const userIds = [...new Set(everyone.map((e) => e.userId))];
  return {
    rows: rows.slice(0, filter.limit),
    more: rows.length > filter.limit,
    total: rows.length,
    breakGlassCount: everyone.filter((e) => e.breakGlass).length,
    users: userIds
      .map((id) => {
        const p = listRecords("practitioners").find((x) => x.id === id);
        return { id, name: p ? staffName(p) : id };
      })
      .sort((a, b) => a.name.localeCompare(b.name)),
    resourceTypes: [...new Set(everyone.map((e) => e.resourceType))].sort(),
    canExport: can(user.role, "audit-log", "export"),
  };
}

const csvCell = (value: string | undefined) => {
  const text = value ?? "";
  // Quote every cell; double any quotes; stop spreadsheet formulas running
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
};

/** Every matching event as CSV. The export itself is logged. */
export function exportAuditCsv(filter: AuditDeskFilter): string {
  assertCan("audit-log", "export");
  const rows = matching(filter);
  const header = ["Time (UTC)", "User", "Role", "Facility", "Action", "Record type", "Record ID", "Patient group ID", "Break glass", "Reason", "Summary"];
  const lines = rows.map((r) =>
    [r.event.at, r.userName, r.roleLabel, r.facilityName, r.event.action, r.event.resourceType, r.event.resourceId, r.patientMpi, r.event.breakGlass ? "yes" : "no", r.event.reason, r.event.summary].map(csvCell).join(","),
  );
  logAudit({ action: "export", resourceType: "AuditEvent", facilityId: null, summary: `Exported ${rows.length} audit log entries` });
  return [header.map(csvCell).join(","), ...lines].join("\n");
}
