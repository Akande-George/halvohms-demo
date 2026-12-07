/**
 * Attending and resident doctors.
 *
 * Residents (and interns) work under a supervising attending. Two kinds of
 * their work wait for that attending's co-signature:
 * - discharge summaries (cannot be printed until signed)
 * - operations where the resident is the lead surgeon (cannot start until signed)
 * The attending sees these on the "To co-sign" page.
 */
import type { CoSignature, DoctorGrade, ID, Practitioner } from "@/lib/types";
import { findProcedure } from "@/lib/codes/procedures";
import { nowIso } from "@/lib/utils/time";
import { allowedFacilityIds, assertCan, assertFacilityAccess } from "./access";
import { logAudit } from "./audit";
import { NotFoundError, PermissionError, RuleError } from "./errors";
import { activeOnly, findRecord, listRecords, updateRecord } from "./records";
import { staffName } from "./staff";

const isDoctor = (p: Practitioner) => p.role === "doctor" || p.role === "specialist";

/** Attending or resident. Null for anyone who is not a doctor. Specialists are always attending. */
export function gradeOf(p: Practitioner): DoctorGrade | null {
  if (!isDoctor(p)) return null;
  if (p.role === "specialist") return "attending";
  return p.grade ?? "attending";
}

/** "Attending", "Resident" or "Intern" (an intern is supervised like a resident). */
export function gradeLabel(p: Practitioner): string | null {
  const grade = gradeOf(p);
  if (!grade) return null;
  if (grade === "attending") return "Attending";
  return /house officer|intern/i.test(p.title) ? "Intern" : "Resident";
}

/** The co-signature a resident's work needs, or undefined for attendings. */
export function cosignFor(author: Practitioner): CoSignature | undefined {
  if (gradeOf(author) !== "resident") return undefined;
  if (!author.supervisorId) throw new RuleError("This resident has no supervising attending. Ask HR to set one.");
  return { supervisorId: author.supervisorId, residentId: author.id, status: "pending" };
}

export interface CosignItem {
  kind: "discharge-summary" | "operation";
  id: ID;
  patientId: ID;
  patientName: string;
  residentName: string;
  title: string;
  /** When the summary was written, or when the operation is planned */
  at: string;
  facilityId: ID;
}

const patientNameOf = (id: ID) => {
  const p = findRecord("patients", id);
  return p ? `${p.name.given} ${p.name.family}` : "Patient";
};
const staffNameOf = (id: ID) => {
  const p = findRecord("practitioners", id);
  return p ? staffName(p) : "Unknown";
};

/** Work waiting for the signed-in attending's co-signature, oldest first. */
export function getCosignQueue(): CosignItem[] {
  const user = assertCan("cosign", "view");
  // Only items at facilities this attending works at
  const here = new Set(allowedFacilityIds(user));
  const mine = (c: CoSignature | undefined, facilityId: ID) => c?.status === "pending" && c.supervisorId === user.id && here.has(facilityId);
  const documents: CosignItem[] = activeOnly(listRecords("documents"))
    .filter((d) => mine(d.cosign, d.facilityId))
    .map((d) => ({ kind: "discharge-summary", id: d.id, patientId: d.patientId, patientName: patientNameOf(d.patientId), residentName: staffNameOf(d.cosign!.residentId), title: d.title, at: d.createdAt, facilityId: d.facilityId }));
  const operations: CosignItem[] = activeOnly(listRecords("theatreBookings"))
    .filter((b) => mine(b.cosign, b.facilityId) && b.bookingStatus === "scheduled")
    .map((b) => ({ kind: "operation", id: b.id, patientId: b.patientId, patientName: patientNameOf(b.patientId), residentName: staffNameOf(b.cosign!.residentId), title: findProcedure(b.procedureId)?.name ?? "Operation", at: b.scheduledStart, facilityId: b.facilityId }));
  return [...documents, ...operations].sort((a, b) => a.at.localeCompare(b.at));
}

/** Only the named supervisor signs, and only once. */
function assertSupervisor(user: Practitioner, cosign: CoSignature | undefined): void {
  if (!cosign) throw new RuleError("This does not need a co-signature.");
  if (cosign.status === "signed") throw new RuleError("This has already been co-signed.");
  if (cosign.supervisorId !== user.id) throw new PermissionError("Only the resident's supervising attending can co-sign this.");
}

/** The attending co-signs a resident's discharge summary. It can then be printed. */
export function cosignDocument(id: ID) {
  const user = assertCan("cosign", "approve");
  const doc = findRecord("documents", id);
  if (!doc || doc.recordStatus !== "active") throw new NotFoundError("Document", id);
  assertSupervisor(user, doc.cosign);
  assertFacilityAccess(user, doc.facilityId);
  const updated = updateRecord("documents", id, { cosign: { ...doc.cosign!, status: "signed", signedAt: nowIso() } }, user.id);
  logAudit({ action: "update", resourceType: "DocumentReference", resourceId: id, patientId: doc.patientId, facilityId: doc.facilityId, summary: `Co-signed "${doc.title}" written by ${staffNameOf(doc.cosign!.residentId)}` });
  return updated;
}

/** The attending co-signs an operation a resident will lead. It can then start. */
export function cosignOperation(id: ID) {
  const user = assertCan("cosign", "approve");
  const booking = findRecord("theatreBookings", id);
  if (!booking || booking.recordStatus !== "active") throw new NotFoundError("Operation", id);
  assertSupervisor(user, booking.cosign);
  assertFacilityAccess(user, booking.facilityId);
  const updated = updateRecord("theatreBookings", id, { cosign: { ...booking.cosign!, status: "signed", signedAt: nowIso() } }, user.id);
  logAudit({ action: "update", resourceType: "Appointment", resourceId: id, patientId: booking.patientId, facilityId: booking.facilityId, summary: `Co-signed an operation led by ${staffNameOf(booking.cosign!.residentId)}` });
  return updated;
}

/** Shown on the chart and theatre list: who still has to sign. */
export function cosignStatusText(cosign?: CoSignature): string | null {
  if (!cosign) return null;
  return cosign.status === "signed" ? `Co-signed by ${staffNameOf(cosign.supervisorId)}` : `Awaiting co-signature by ${staffNameOf(cosign.supervisorId)}`;
}
