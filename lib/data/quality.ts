/**
 * The quality control officer's incident and feedback log.
 *
 * A case is opened (incident, complaint, compliment or suggestion), assigned
 * to a staff member to look into, followed up with notes, and closed with an
 * outcome. Cases are never deleted. The log shows patient names only, never
 * clinical notes (minimum access).
 */
import type { FacilityScope, ID, Practitioner, QualityCase, QualityCaseKind, QualityCaseStatus } from "@/lib/types";
import { nowIso } from "@/lib/utils/time";
import { richTextLength } from "@/lib/utils/rich-text";
import { assertCan, assertFacilityAccess, assertPatientAccess, canAccessPatient, inFacilities, requireFacility, resolveScope } from "./access";
import { logAudit } from "./audit";
import { NotFoundError, RuleError } from "./errors";
import { activeOnly, findRecord, insertRecord, listRecords, updateRecord } from "./records";
import { qualityCaseSchema, type QualityCaseInput } from "./schemas";
import { staffName } from "./staff";

export const QUALITY_KIND_LABEL: Record<QualityCaseKind, string> = {
  incident: "Patient safety incident",
  complaint: "Complaint",
  compliment: "Compliment",
  suggestion: "Suggestion",
};

export const QUALITY_STATUS_LABEL: Record<QualityCaseStatus, string> = {
  open: "Open",
  assigned: "Being looked into",
  closed: "Closed",
};

/** A case with the names a screen needs. */
export interface QualityCaseRow {
  qualityCase: QualityCase;
  patientName?: string;
  departmentName?: string;
  assigneeName?: string;
  facilityName: string;
  /** Follow-up notes with their author's name */
  updates: { at: string; byName: string; text: string }[];
}

const SEVERITY_ORDER = { severe: 0, moderate: 1, low: 2 } as const;
const nameOfStaff = (id?: ID) => {
  const p = id ? findRecord("practitioners", id) : undefined;
  return p ? staffName(p) : undefined;
};

function toRow(c: QualityCase, user: Practitioner): QualityCaseRow {
  const patient = c.patientId ? findRecord("patients", c.patientId) : undefined;
  return {
    qualityCase: c,
    // Name only, and only for patients this user may open
    patientName: patient && canAccessPatient(user, patient) ? `${patient.name.given} ${patient.name.family}` : undefined,
    departmentName: c.departmentId ? findRecord("departments", c.departmentId)?.name : undefined,
    assigneeName: nameOfStaff(c.assigneeId),
    facilityName: findRecord("facilities", c.facilityId)?.name ?? "",
    updates: c.updates.map((u) => ({ at: u.at, byName: nameOfStaff(u.by) ?? "Staff", text: u.text })),
  };
}

/** Cases in scope. Open ones first, most serious first, then newest. */
export function getQualityCases(filter: { scope?: FacilityScope; status?: QualityCaseStatus | "not-closed"; kind?: QualityCaseKind } = {}): QualityCaseRow[] {
  const user = assertCan("quality", "view");
  const ids = resolveScope(filter.scope);
  return activeOnly(listRecords("qualityCases"))
    .filter((c) => inFacilities(c.facilityId, ids))
    .filter((c) => !filter.status || (filter.status === "not-closed" ? c.caseStatus !== "closed" : c.caseStatus === filter.status))
    .filter((c) => !filter.kind || c.kind === filter.kind)
    .sort(
      (a, b) =>
        Number(a.caseStatus === "closed") - Number(b.caseStatus === "closed") ||
        SEVERITY_ORDER[a.severity ?? "low"] - SEVERITY_ORDER[b.severity ?? "low"] ||
        b.createdAt.localeCompare(a.createdAt),
    )
    .map((c) => toRow(c, user));
}

function loadCase(id: ID): QualityCase {
  const c = findRecord("qualityCases", id);
  if (!c || c.recordStatus !== "active") throw new NotFoundError("Quality case", id);
  return c;
}

/** "QC-ILR-0007": facility short code and a running number. */
function nextReference(facilityId: ID): string {
  const code = findRecord("facilities", facilityId)?.code.split("-").pop() ?? "FAC";
  const count = listRecords("qualityCases").filter((c) => c.facilityId === facilityId).length;
  return `QC-${code}-${String(count + 1).padStart(4, "0")}`;
}

/** Log a new case at the facility in the switcher (or the one given). */
export function openQualityCase(input: QualityCaseInput, facilityId?: ID): QualityCase {
  const user = assertCan("quality", "create");
  const facility = requireFacility(facilityId);
  const data = qualityCaseSchema.parse(input);
  if (data.patientId) {
    // The patient must be one this officer may open, and registered at this facility
    const patient = findRecord("patients", data.patientId);
    if (!patient) throw new NotFoundError("Patient", data.patientId);
    assertPatientAccess(patient);
    if (!patient.mrns.some((m) => m.facilityId === facility)) throw new RuleError("Choose a patient registered at this facility.");
  }
  if (data.departmentId && findRecord("departments", data.departmentId)?.facilityId !== facility) throw new RuleError("Choose a department at this facility.");
  const created = insertRecord(
    "qualityCases",
    {
      resourceType: "QualityCase",
      facilityId: facility,
      reference: nextReference(facility),
      kind: data.kind,
      title: data.title,
      description: data.description,
      // Compliments and suggestions have no severity
      severity: data.kind === "incident" || data.kind === "complaint" ? data.severity : undefined,
      source: data.source,
      patientId: data.patientId || undefined,
      departmentId: data.departmentId || undefined,
      caseStatus: "open",
      updates: [],
    },
    user.id,
    "qc",
  );
  logAudit({ action: "create", resourceType: "QualityCase", resourceId: created.id, patientId: created.patientId, facilityId: facility, summary: `Logged ${QUALITY_KIND_LABEL[created.kind].toLowerCase()}: ${created.title}` });
  return created;
}

/** Ask a staff member at the same facility to look into it. */
export function assignQualityCase(id: ID, assigneeId: ID, note?: string): QualityCase {
  const user = assertCan("quality", "update");
  const c = loadCase(id);
  assertFacilityAccess(user, c.facilityId, "This case");
  if (c.caseStatus === "closed") throw new RuleError("This case is closed.");
  const assignee = findRecord("practitioners", assigneeId);
  if (!assignee || assignee.employmentStatus !== "active" || !assignee.facilityIds.includes(c.facilityId)) throw new RuleError("Choose a staff member who works at this facility.");
  const text = `Assigned to ${staffName(assignee)}${note?.trim() ? `: ${note.trim()}` : "."}`;
  const updated = updateRecord("qualityCases", id, { caseStatus: "assigned", assigneeId, updates: [...c.updates, { at: nowIso(), by: user.id, text }] }, user.id);
  logAudit({ action: "update", resourceType: "QualityCase", resourceId: id, patientId: c.patientId, facilityId: c.facilityId, summary: `${c.reference} assigned to ${staffName(assignee)}` });
  return updated;
}

/** Add a follow-up note (what was found, who was spoken to). */
export function addQualityCaseNote(id: ID, text: string): QualityCase {
  const user = assertCan("quality", "update");
  const c = loadCase(id);
  assertFacilityAccess(user, c.facilityId, "This case");
  if (c.caseStatus === "closed") throw new RuleError("This case is closed.");
  // Notes may be formatted: count only the visible characters
  if (richTextLength(text) < 5) throw new RuleError("Write a short note (at least 5 characters).");
  const updated = updateRecord("qualityCases", id, { updates: [...c.updates, { at: nowIso(), by: user.id, text: text.trim() }] }, user.id);
  logAudit({ action: "update", resourceType: "QualityCase", resourceId: id, patientId: c.patientId, facilityId: c.facilityId, summary: `Note added to ${c.reference}` });
  return updated;
}

/** Close with what was found and done. The case and its history stay on record. */
export function closeQualityCase(id: ID, outcome: string): QualityCase {
  const user = assertCan("quality", "update");
  const c = loadCase(id);
  assertFacilityAccess(user, c.facilityId, "This case");
  if (c.caseStatus === "closed") throw new RuleError("This case is already closed.");
  if (richTextLength(outcome) < 15) throw new RuleError("Write the outcome: what was found and what was done (at least 15 characters).");
  const at = nowIso();
  const updated = updateRecord("qualityCases", id, { caseStatus: "closed", outcome: outcome.trim(), closedAt: at, updates: [...c.updates, { at, by: user.id, text: `Closed: ${outcome.trim()}` }] }, user.id);
  logAudit({ action: "status-change", resourceType: "QualityCase", resourceId: id, patientId: c.patientId, facilityId: c.facilityId, summary: `${c.reference} closed` });
  return updated;
}

/** Staff at a facility a case can be assigned to (names and titles only). */
export function getQualityAssignees(facilityId: ID): { id: ID; name: string; title: string }[] {
  const user = assertCan("quality", "update");
  assertFacilityAccess(user, facilityId);
  return activeOnly(listRecords("practitioners"))
    .filter((p) => p.employmentStatus === "active" && p.facilityIds.includes(facilityId) && p.role !== "hmo-rep" && p.id !== user.id)
    .sort((a, b) => a.name.family.localeCompare(b.name.family))
    .map((p) => ({ id: p.id, name: staffName(p), title: p.title }));
}

/** Departments at a facility, for tagging a case (where it happened). */
export function getQualityDepartments(facilityId: ID): { id: ID; name: string }[] {
  const user = assertCan("quality", "view");
  assertFacilityAccess(user, facilityId);
  return activeOnly(listRecords("departments"))
    .filter((d) => d.facilityId === facilityId)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((d) => ({ id: d.id, name: d.name }));
}
