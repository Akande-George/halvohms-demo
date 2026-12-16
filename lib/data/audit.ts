/**
 * Audit log: every read and write of a patient record is recorded here.
 * Entries are append-only; nothing in the app can edit or remove them.
 */
import type { AuditAction, AuditEvent, FacilityScope, ID } from "@/lib/types";
import { newId } from "@/lib/utils/ids";
import { richTextToPlain } from "@/lib/utils/rich-text";
import { findRecord, listRecords } from "./records";
import { readCollection, writeCollection } from "./store";
import { getSession } from "./session";
import { assertCan, resolveScope } from "./access";

/** A repeat "read" of the same record by the same user within this window is not logged again. */
const READ_DEDUPE_MS = 2 * 60 * 1000;

export interface AuditInput {
  action: AuditAction;
  resourceType: string;
  resourceId?: ID;
  patientId?: ID;
  summary: string;
  reason?: string;
  breakGlass?: boolean;
  /** Defaults to the facility the user is currently viewing */
  facilityId?: ID | null;
}

/**
 * Record an audit event for the signed-in user. Does nothing if nobody is
 * signed in (for example while the seed data is being built).
 */
export function logAudit(input: AuditInput): AuditEvent | null {
  const session = getSession();
  if (!session) return null;
  const events = readCollection("auditEvents");
  const now = Date.now();

  if (input.action === "read" && input.resourceId) {
    // Skip duplicates so opening a chart and switching tabs is one entry, not ten
    const recent = events.findLast(
      (e) => e.userId === session.practitionerId && e.action === "read" && e.resourceId === input.resourceId,
    );
    if (recent && now - new Date(recent.at).getTime() < READ_DEDUPE_MS) return recent;
  }

  const event: AuditEvent = {
    id: newId("aud"),
    at: new Date(now).toISOString(),
    userId: session.practitionerId,
    role: session.role,
    facilityId:
      input.facilityId !== undefined
        ? input.facilityId
        : session.activeFacility === "all"
          ? null
          : session.activeFacility,
    action: input.action,
    resourceType: input.resourceType,
    resourceId: input.resourceId,
    patientId: input.patientId,
    // Reasons and notes may come from the rich text editor; the audit log keeps plain text only
    reason: input.reason === undefined ? undefined : richTextToPlain(input.reason),
    breakGlass: input.breakGlass ?? false,
    summary: richTextToPlain(input.summary),
  };
  // Silent write: logging a read during a page render must not trigger another render
  writeCollection("auditEvents", [...events, event], true);
  return event;
}

export interface AuditFilter {
  scope?: FacilityScope;
  patientId?: ID;
  userId?: ID;
  action?: AuditAction;
  breakGlassOnly?: boolean;
  resourceType?: string;
  /** Only events after this time */
  since?: string;
  /** Only events before this time */
  until?: string;
  limit?: number;
}

/** Audit log viewer (admins). Newest first. */
export function getAuditEvents(filter: AuditFilter = {}): AuditEvent[] {
  const viewer = assertCan("audit-log", "view");
  const facilityIds = resolveScope(filter.scope);
  // Events with no facility (sign-ins, access changes) are group-wide. Minimum access:
  // a group admin sees them all; anyone else only when the person acting works at one of their facilities.
  const groupWide = viewer.role === "group-super-admin";
  const colleague = (userId: ID) => !!findRecord("practitioners", userId)?.facilityIds.some((f) => facilityIds.includes(f));
  const rows = listRecords("auditEvents")
    .filter((e) => (e.facilityId === null ? groupWide || colleague(e.userId) : facilityIds.includes(e.facilityId)))
    .filter((e) => !filter.patientId || e.patientId === filter.patientId)
    .filter((e) => !filter.userId || e.userId === filter.userId)
    .filter((e) => !filter.action || e.action === filter.action)
    .filter((e) => !filter.breakGlassOnly || e.breakGlass)
    .filter((e) => !filter.resourceType || e.resourceType === filter.resourceType)
    .filter((e) => !filter.since || e.at >= filter.since)
    .filter((e) => !filter.until || e.at < filter.until)
    .sort((a, b) => b.at.localeCompare(a.at));
  return rows.slice(0, filter.limit ?? 500);
}

/** Who has looked at this patient's record. Used by the data subject access view. */
export function getPatientAccessLog(patientId: ID): AuditEvent[] {
  return listRecords("auditEvents")
    .filter((e) => e.patientId === patientId)
    .sort((a, b) => b.at.localeCompare(a.at));
}
