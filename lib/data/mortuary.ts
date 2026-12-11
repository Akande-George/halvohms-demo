/**
 * The mortuary: receive a body (body tag, cold room space, property list),
 * clear coroner cases with the police, record embalming, and release the body
 * to the family with their identity checked and signed for.
 *
 * Storage is charged per day at release, and embalming when done. An unpaid
 * bill is shown as a warning but does not stop the release.
 */
import type { DeathRecord, FacilityScope, ID, Kobo, MortuaryCase } from "@/lib/types";
import { nowIso } from "@/lib/utils/time";
import { assertCan, assertFacilityAccess, inFacilities, resolveScope } from "./access";
import { logAudit } from "./audit";
import { postCharge } from "./billing";
import { balanceDue } from "./billing-math";
import { MORTUARY_SPACES, mortuaryAt, underlyingCause } from "./deaths";
import { mortuaryAdmitSchema, releaseSchema, type ReleaseInput } from "./death-schemas";
import { NotFoundError, RuleError } from "./errors";
import { activeOnly, findRecord, insertRecord, listRecords, updateRecord } from "./records";
import { staffName } from "./staff";

const DAY = 86_400_000;

/** Cold room spaces in rows of six: A1 to A6, B1 to B6 ... */
export function mortuarySpaces(facilityId: ID): string[] {
  const total = MORTUARY_SPACES[facilityId] ?? 0;
  return Array.from({ length: total }, (_, i) => `${String.fromCharCode(65 + Math.floor(i / 6))}${(i % 6) + 1}`);
}

function usedSpaces(facilityId: ID): Set<string> {
  return new Set(activeOnly(listRecords("mortuaryCases")).filter((c) => c.facilityId === facilityId && c.caseStatus === "in-mortuary").map((c) => c.space));
}

/** Days in the mortuary, counting any part of a day as a day (at least 1). */
export function daysKept(c: Pick<MortuaryCase, "admittedAt">, until = Date.now()): number {
  return Math.max(1, Math.ceil((until - Date.parse(c.admittedAt)) / DAY));
}

/** What the family still owes on the patient's bills (their share, not the HMO's). */
function unpaidKobo(patientId: ID): Kobo {
  return activeOnly(listRecords("invoices"))
    .filter((i) => i.patientId === patientId)
    .reduce((sum, i) => sum + balanceDue(i), 0);
}

function loadCase(id: ID): MortuaryCase {
  const c = findRecord("mortuaryCases", id);
  if (!c || c.recordStatus !== "active") throw new NotFoundError("Mortuary case", id);
  return c;
}

export interface MortuaryRow {
  mortuaryCase: MortuaryCase;
  patientName: string;
  mpiId: string;
  certificateNumber: string;
  cause: string;
  diedAt: string;
  days: number;
  unpaidKobo: Kobo;
  /** Why it cannot be released yet, if anything stops it */
  releaseBlock?: string;
}

export interface AwaitingRow {
  death: DeathRecord;
  patientName: string;
  cause: string;
}

const nameOf = (patientId: ID) => {
  const p = findRecord("patients", patientId);
  return { name: p ? `${p.name.given} ${p.name.family}` : "Unknown", mpi: p?.mpiId ?? "" };
};

function toRow(c: MortuaryCase): MortuaryRow {
  const death = findRecord("deathRecords", c.deathRecordId);
  const who = nameOf(c.patientId);
  return {
    mortuaryCase: c,
    patientName: who.name,
    mpiId: who.mpi,
    certificateNumber: death?.certificateNumber ?? "",
    cause: death ? underlyingCause(death) : "",
    diedAt: death?.diedAt ?? c.admittedAt,
    days: daysKept(c, c.release ? Date.parse(c.release.at) : Date.now()),
    unpaidKobo: unpaidKobo(c.patientId),
    releaseBlock: c.coronerHold && !c.policeClearance ? "Coroner case: waiting for police clearance" : death && !death.countersigned ? "Waiting for the Medical Director to countersign the certificate" : undefined,
  };
}

/** The mortuary board: bodies to receive, bodies kept, and recent releases. */
export function getMortuaryBoard(scope?: FacilityScope): { awaiting: AwaitingRow[]; kept: MortuaryRow[]; released: MortuaryRow[]; spaces: { facilityId: ID; total: number; used: number }[] } {
  assertCan("mortuary", "view");
  const ids = resolveScope(scope);
  const cases = activeOnly(listRecords("mortuaryCases")).filter((c) => inFacilities(c.facilityId, ids));
  const admitted = new Set(cases.map((c) => c.deathRecordId));
  const awaiting = activeOnly(listRecords("deathRecords"))
    .filter((d) => inFacilities(d.facilityId, ids) && mortuaryAt(d.facilityId) && !admitted.has(d.id))
    .sort((a, b) => a.diedAt.localeCompare(b.diedAt))
    .map((d) => ({ death: d, patientName: nameOf(d.patientId).name, cause: underlyingCause(d) }));
  const kept = cases.filter((c) => c.caseStatus === "in-mortuary").sort((a, b) => a.space.localeCompare(b.space)).map(toRow);
  const released = cases
    .filter((c) => c.caseStatus === "released" && Date.now() - Date.parse(c.release!.at) < 30 * DAY)
    .sort((a, b) => b.release!.at.localeCompare(a.release!.at))
    .map(toRow);
  const spaces = ids.filter(mortuaryAt).map((f) => ({ facilityId: f, total: MORTUARY_SPACES[f], used: usedSpaces(f).size }));
  return { awaiting, kept, released, spaces };
}

/** Free cold room spaces at a facility. */
export function getFreeMortuarySpaces(facilityId: ID): string[] {
  const user = assertCan("mortuary", "create");
  assertFacilityAccess(user, facilityId);
  const used = usedSpaces(facilityId);
  return mortuarySpaces(facilityId).filter((s) => !used.has(s));
}

/** Receive a body: a body tag, a cold room space and the property list. Needs a certified death. */
export function admitToMortuary(deathRecordId: ID, input: { space: string; property: string }): MortuaryCase {
  const user = assertCan("mortuary", "create");
  const death = findRecord("deathRecords", deathRecordId);
  if (!death || death.recordStatus !== "active") throw new NotFoundError("Death record", deathRecordId);
  assertFacilityAccess(user, death.facilityId, "This death");
  if (!mortuaryAt(death.facilityId)) throw new RuleError("This facility has no mortuary.");
  if (activeOnly(listRecords("mortuaryCases")).some((c) => c.deathRecordId === death.id)) throw new RuleError("This body has already been received.");
  const data = mortuaryAdmitSchema.parse(input);
  if (!mortuarySpaces(death.facilityId).includes(data.space)) throw new RuleError("Choose a space in this mortuary.");
  if (usedSpaces(death.facilityId).has(data.space)) throw new RuleError(`Space ${data.space} is taken.`);
  const code = findRecord("facilities", death.facilityId)?.code.split("-").pop() ?? "FAC";
  const count = listRecords("mortuaryCases").filter((c) => c.facilityId === death.facilityId).length;
  const at = nowIso();
  const created = insertRecord(
    "mortuaryCases",
    {
      resourceType: "MortuaryCase",
      facilityId: death.facilityId,
      patientId: death.patientId,
      deathRecordId: death.id,
      tagNumber: `MRT-${code}-${String(count + 1).padStart(4, "0")}`,
      space: data.space,
      admittedAt: at,
      property: data.property,
      coronerHold: death.coronerCase,
      caseStatus: "in-mortuary",
    },
    user.id,
    "mrt",
  );
  logAudit({ action: "create", resourceType: "MortuaryCase", resourceId: created.id, patientId: death.patientId, facilityId: death.facilityId, summary: `Body received into the mortuary (${created.tagNumber}, space ${created.space})` });
  return created;
}

/** The police clear a coroner case (after any post-mortem). Release is then possible. */
export function recordPoliceClearance(caseId: ID, officer: string, reference: string): MortuaryCase {
  const user = assertCan("mortuary", "update");
  const c = loadCase(caseId);
  assertFacilityAccess(user, c.facilityId, "This case");
  if (!c.coronerHold) throw new RuleError("This is not a coroner case.");
  if (c.policeClearance) throw new RuleError("Police clearance is already recorded.");
  if (officer.trim().length < 3 || reference.trim().length < 3) throw new RuleError("Enter the officer's name and the police reference.");
  const updated = updateRecord("mortuaryCases", c.id, { policeClearance: { at: nowIso(), by: user.id, officer: officer.trim(), reference: reference.trim() } }, user.id);
  logAudit({ action: "update", resourceType: "MortuaryCase", resourceId: c.id, patientId: c.patientId, facilityId: c.facilityId, summary: `Police clearance recorded for ${c.tagNumber} (${reference.trim()})` });
  return updated;
}

/** The body has been embalmed. The fee goes on the bill. */
export function recordEmbalming(caseId: ID): MortuaryCase {
  const user = assertCan("mortuary", "update");
  const c = loadCase(caseId);
  assertFacilityAccess(user, c.facilityId, "This case");
  if (c.caseStatus !== "in-mortuary") throw new RuleError("This body has been released.");
  if (c.embalmedAt) throw new RuleError("Embalming is already recorded.");
  postCharge({ patientId: c.patientId, facilityId: c.facilityId, category: "mortuary", code: "MORT-EMB", description: "Embalming", sourceType: "MortuaryCase", sourceId: c.id }, user.id);
  const updated = updateRecord("mortuaryCases", c.id, { embalmedAt: nowIso() }, user.id);
  logAudit({ action: "update", resourceType: "MortuaryCase", resourceId: c.id, patientId: c.patientId, facilityId: c.facilityId, summary: `Embalming recorded for ${c.tagNumber}` });
  return updated;
}

/**
 * Release the body to the family. Coroner cases need police clearance first.
 * The person collecting shows ID and signs. Storage days are charged now.
 * Returns what the family still owes, to show as a reminder.
 */
export function releaseBody(caseId: ID, input: ReleaseInput): { mortuaryCase: MortuaryCase; unpaidKobo: Kobo } {
  const user = assertCan("mortuary", "approve");
  const c = loadCase(caseId);
  assertFacilityAccess(user, c.facilityId, "This case");
  if (c.caseStatus !== "in-mortuary") throw new RuleError("This body has already been released.");
  if (c.coronerHold && !c.policeClearance) throw new RuleError("This is a coroner case. Record the police clearance before release.");
  const data = releaseSchema.parse(input);
  if (!findRecord("deathRecords", c.deathRecordId)?.countersigned) throw new RuleError("The Medical Director has not countersigned the death certificate yet.");
  const at = nowIso();
  const days = daysKept(c, Date.parse(at));
  postCharge({ patientId: c.patientId, facilityId: c.facilityId, category: "mortuary", code: "MORT-DAY", description: `Mortuary storage, ${days} day(s)`, quantity: days, sourceType: "MortuaryCase", sourceId: c.id }, user.id);
  const updated = updateRecord(
    "mortuaryCases",
    c.id,
    {
      caseStatus: "released",
      release: { at, by: user.id, collectorName: data.collectorName, relationship: data.relationship, phone: data.phone, idType: data.idType, idNumber: data.idNumber, undertaker: data.undertaker || undefined },
    },
    user.id,
  );
  logAudit({ action: "status-change", resourceType: "MortuaryCase", resourceId: c.id, patientId: c.patientId, facilityId: c.facilityId, summary: `${c.tagNumber} released to ${data.collectorName} (${data.relationship}) by ${staffName(user)}` });
  return { mortuaryCase: updated, unpaidKobo: unpaidKobo(c.patientId) };
}
