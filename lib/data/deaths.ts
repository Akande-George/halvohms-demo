/**
 * Recording a death. A doctor certifies it in the shape of the WHO medical
 * certificate of cause of death (MCCD). Recording it:
 * - marks the patient as deceased (their record is kept, never deleted)
 * - ends open visits and admissions ("died"), frees the bed for a terminal clean
 * - stops medicines still due, cancels future appointments, orders not yet
 *   started and planned operations
 * - files the certificate on the chart and asks a porter to take the body to the mortuary
 * Unnatural deaths and people brought in dead are coroner cases: the mortuary
 * holds the body until the police clear it (see mortuary.ts).
 * The facility's Medical Director countersigns every certificate; until then
 * the body cannot be released. Their own certificates count as countersigned.
 */
import type { CauseOfDeath, DeathRecord, FacilityScope, ID, Patient } from "@/lib/types";
import { icd10 } from "./diagnosis-codes";
import { addMinutesIso, formatDateTime, lagosToIso, nowIso } from "@/lib/utils/time";
import { richTextToPlain } from "@/lib/utils/rich-text";
import { assertCan, assertFacilityAccess, assertPatientAccess, inFacilities, requireFacility, resolveScope } from "./access";
import { logAudit } from "./audit";
import { reverseCharge } from "./billing";
import { deathSchema, type DeathInput } from "./death-schemas";
import { NotFoundError, RuleError } from "./errors";
import { chargeUnbilledBedDays } from "./inpatient";
import { cancelRemainingDoses } from "./injections";
import { activeOnly, findRecord, insertRecord, listRecords, updateRecord } from "./records";
import { staffName } from "./staff";

export const MANNER_LABEL: Record<DeathRecord["manner"], string> = {
  natural: "Natural causes",
  accident: "Accident",
  assault: "Assault",
  "self-harm": "Self-harm",
  undetermined: "Could not be determined",
};
export const PLACE_LABEL: Record<DeathRecord["place"], string> = {
  ward: "On the ward",
  emergency: "In the emergency department",
  theatre: "In theatre",
  "brought-in-dead": "Brought in dead",
  other: "Elsewhere in the hospital",
};

/** "MCCD-ILR-2026-0004": facility, year and a running number. */
function nextCertificateNumber(facilityId: ID, diedAt: string): string {
  const code = findRecord("facilities", facilityId)?.code.split("-").pop() ?? "FAC";
  const year = diedAt.slice(0, 4);
  const count = listRecords("deathRecords").filter((d) => d.facilityId === facilityId && d.certificateNumber.includes(`-${year}-`)).length;
  return `MCCD-${code}-${year}-${String(count + 1).padStart(4, "0")}`;
}

/** The underlying cause in words (the last line of Part I). */
export function underlyingCause(record: Pick<DeathRecord, "causeChain">): string {
  return record.causeChain[record.causeChain.length - 1]?.display ?? "Not recorded";
}

/**
 * End everything still open for this patient. No permission check: recording
 * the death was already checked.
 */
function closeCareAfterDeath(patient: Patient, record: DeathRecord, actorId: ID): void {
  const reason = "Patient died";
  const now = nowIso();
  // Visits and admissions
  for (const enc of activeOnly(listRecords("encounters")).filter((e) => e.patientId === patient.id && !["finished", "cancelled"].includes(e.encounterStatus))) {
    const stay = enc.hospitalisation;
    if (stay && !stay.dischargedAt) {
      chargeUnbilledBedDays(enc, actorId);
      const bed = findRecord("beds", stay.bedId);
      if (bed) {
        updateRecord("beds", bed.id, { bedStatus: "cleaning", patientId: null, encounterId: null }, actorId);
        insertRecord(
          "workTasks",
          { facilityId: enc.facilityId, taskType: "cleaning", description: "Terminal clean after a death", location: `${findRecord("wards", stay.wardId)?.name ?? "Ward"}, bed ${bed.label}`, taskStatus: "open", dueAt: addMinutesIso(now, 90) },
          actorId,
          "task",
        );
      }
      const summary = `Died ${formatDateTime(record.diedAt)}. Cause: ${record.causeChain.map((c) => c.display).join(", due to ")}.`;
      updateRecord("encounters", enc.id, { encounterStatus: "finished", periodEnd: now, hospitalisation: { ...stay, dischargedAt: now, dischargedBy: actorId, dischargeSummary: summary, dischargeDisposition: "died" } }, actorId);
    } else {
      updateRecord("encounters", enc.id, { encounterStatus: "finished", periodEnd: now }, actorId);
    }
  }
  // Medicines still due, and prescriptions still active
  for (const dose of listRecords("medicationAdministrations").filter((m) => m.patientId === patient.id && m.adminStatus === "due")) {
    updateRecord("medicationAdministrations", dose.id, { adminStatus: "held", note: reason }, actorId);
  }
  for (const rx of activeOnly(listRecords("medicationRequests")).filter((m) => m.patientId === patient.id && (m.requestStatus === "active" || m.requestStatus === "on-hold"))) {
    updateRecord("medicationRequests", rx.id, { requestStatus: "cancelled" }, actorId);
  }
  // Clinic injections still to come
  cancelRemainingDoses({ patientId: patient.id }, reason, actorId);
  // Future appointments
  for (const appt of activeOnly(listRecords("appointments")).filter((a) => a.patientId === patient.id && a.appointmentStatus === "booked")) {
    updateRecord("appointments", appt.id, { appointmentStatus: "cancelled" }, actorId);
  }
  // Lab and imaging orders not yet started (their charges are reversed)
  for (const order of activeOnly(listRecords("serviceRequests")).filter((r) => r.patientId === patient.id && r.stage === "ordered" && r.category !== "referral")) {
    reverseCharge("ServiceRequest", order.id, actorId, reason);
    updateRecord("serviceRequests", order.id, { stage: "cancelled" }, actorId);
  }
  // Planned operations
  for (const op of activeOnly(listRecords("theatreBookings")).filter((b) => b.patientId === patient.id && b.bookingStatus === "scheduled")) {
    updateRecord("theatreBookings", op.id, { bookingStatus: "cancelled" }, actorId);
  }
}

/** A doctor certifies a death. Returns the death record. */
export function recordDeath(input: DeathInput): DeathRecord {
  const user = assertCan("death-records", "create");
  const data = deathSchema.parse(input);
  const patient = findRecord("patients", data.patientId);
  if (!patient) throw new NotFoundError("Patient", data.patientId);
  assertPatientAccess(patient);
  if (patient.deceased) throw new RuleError("This patient's death is already recorded.");

  const encounter = data.encounterId ? findRecord("encounters", data.encounterId) : undefined;
  if (data.encounterId && (!encounter || encounter.patientId !== patient.id)) throw new RuleError("That visit is not this patient's.");
  const facilityId = encounter?.facilityId ?? requireFacility();
  assertFacilityAccess(user, facilityId);

  const diedAt = lagosToIso(data.diedDate, data.diedTime);
  if (Date.parse(diedAt) > Date.now() + 5 * 60_000) throw new RuleError("The time of death cannot be in the future.");
  if (diedAt.slice(0, 10) < patient.birthDate) throw new RuleError("The time of death is before the date of birth.");

  const toCause = (c: { code: string; interval?: string }): CauseOfDeath => ({ code: c.code, display: icd10(c.code).display, interval: c.interval || undefined });
  const record = insertRecord(
    "deathRecords",
    {
      resourceType: "DeathRecord",
      facilityId,
      patientId: patient.id,
      encounterId: encounter?.id,
      diedAt,
      certifiedById: user.id,
      place: data.place,
      causeChain: data.causeChain.map(toCause),
      contributing: data.contributing.map(toCause),
      manner: data.manner,
      // Unnatural deaths and people brought in dead must be reported to the police and coroner
      coronerCase: data.manner !== "natural" || data.place === "brought-in-dead",
      certificateNumber: nextCertificateNumber(facilityId, diedAt),
      notes: data.notes || undefined,
      // The Medical Director's own certificate needs no second signature
      countersigned: user.medicalDirectorOf === facilityId ? { by: user.id, at: nowIso() } : undefined,
    },
    user.id,
    "death",
  );
  updateRecord("patients", patient.id, { deceased: { at: diedAt, deathRecordId: record.id } }, user.id);
  closeCareAfterDeath(patient, record, user.id);

  // The certificate on the chart, and a porter to take the body to the mortuary
  const partI = record.causeChain.map((c, i) => `I(${"abcd"[i]}) ${c.display} [${c.code}]${c.interval ? `, about ${c.interval}` : ""}`);
  const partII = record.contributing.map((c) => `II ${c.display} [${c.code}]`);
  insertRecord(
    "documents",
    {
      resourceType: "DocumentReference",
      facilityId,
      patientId: patient.id,
      encounterId: encounter?.id,
      title: `Medical certificate of cause of death ${record.certificateNumber}`,
      kind: "death-certificate",
      body: [`Died: ${formatDateTime(diedAt)} (${PLACE_LABEL[record.place].toLowerCase()})`, ...partI, ...partII, `Manner: ${MANNER_LABEL[record.manner]}`, record.coronerCase ? "Reported to the police and coroner." : "", `Certified by ${staffName(user)}`, richTextToPlain(record.notes)].filter(Boolean).join("\n"), // the certificate is plain lines
    },
    user.id,
    "doc",
  );
  if (findRecord("facilities", facilityId) && mortuaryAt(facilityId)) {
    insertRecord(
      "workTasks",
      { facilityId, taskType: "porterage", description: `Take the body of ${patient.name.given} ${patient.name.family} to the mortuary`, location: encounter?.hospitalisation ? `${findRecord("wards", encounter.hospitalisation.wardId)?.name ?? "Ward"}` : PLACE_LABEL[record.place], taskStatus: "open", dueAt: addMinutesIso(nowIso(), 60) },
      user.id,
      "task",
    );
  }
  logAudit({ action: "create", resourceType: "DeathRecord", resourceId: record.id, patientId: patient.id, facilityId, summary: `Death certified (${record.certificateNumber}): ${underlyingCause(record)}${record.coronerCase ? ", coroner case" : ""}` });
  return record;
}

/** The Medical Director countersigns a death certificate at their facility. */
export function countersignDeath(deathRecordId: ID): DeathRecord {
  const user = assertCan("death-records", "approve");
  const record = findRecord("deathRecords", deathRecordId);
  if (!record || record.recordStatus !== "active") throw new NotFoundError("Death record", deathRecordId);
  assertFacilityAccess(user, record.facilityId, "This death");
  if (user.medicalDirectorOf !== record.facilityId) throw new RuleError("Only the Medical Director of this facility can countersign.");
  if (record.countersigned) throw new RuleError("This certificate is already countersigned.");
  const updated = updateRecord("deathRecords", record.id, { countersigned: { by: user.id, at: nowIso() } }, user.id);
  logAudit({ action: "status-change", resourceType: "DeathRecord", resourceId: record.id, patientId: record.patientId, facilityId: record.facilityId, summary: `Death certificate ${record.certificateNumber} countersigned by the Medical Director` });
  return updated;
}

/** How many cold room spaces each facility's mortuary has. The Offa clinic has none and sends bodies to Ilorin. */
export const MORTUARY_SPACES: Record<ID, number> = { "fac-ilr": 12, "fac-lag": 8 };
export function mortuaryAt(facilityId: ID): boolean {
  return (MORTUARY_SPACES[facilityId] ?? 0) > 0;
}

export interface DeathRow {
  record: DeathRecord;
  patientName: string;
  mpiId: string;
  certifiedBy: string;
  facilityName: string;
  /** Who countersigned, or undefined while it waits for the Medical Director */
  countersignedBy?: string;
  /** Where the body is now */
  mortuaryStatus: "awaiting-admission" | "in-mortuary" | "released" | "no-mortuary";
}

/** The death register: newest first. */
export function getDeathRegister(scope?: FacilityScope): DeathRow[] {
  assertCan("death-records", "view");
  const ids = resolveScope(scope);
  const cases = activeOnly(listRecords("mortuaryCases"));
  return activeOnly(listRecords("deathRecords"))
    .filter((d) => inFacilities(d.facilityId, ids))
    .sort((a, b) => b.diedAt.localeCompare(a.diedAt))
    .map((d) => {
      const p = findRecord("patients", d.patientId);
      const doc = findRecord("practitioners", d.certifiedById);
      const mc = cases.find((c) => c.deathRecordId === d.id);
      return {
        record: d,
        patientName: p ? `${p.name.given} ${p.name.family}` : "Unknown",
        mpiId: p?.mpiId ?? "",
        certifiedBy: doc ? staffName(doc) : "Doctor",
        countersignedBy: d.countersigned ? staffName(findRecord("practitioners", d.countersigned.by) ?? { name: { given: "Medical", family: "Director" } }) : undefined,
        facilityName: findRecord("facilities", d.facilityId)?.name ?? "",
        mortuaryStatus: mc ? mc.caseStatus : mortuaryAt(d.facilityId) ? "awaiting-admission" : "no-mortuary",
      };
    });
}

/** One patient's death record, for their chart. */
export function getDeathRecordForPatient(patientId: ID): DeathRecord | null {
  assertCan("death-records", "view");
  const patient = findRecord("patients", patientId);
  if (!patient) throw new NotFoundError("Patient", patientId);
  assertPatientAccess(patient);
  if (!patient.deceased) return null;
  return findRecord("deathRecords", patient.deceased.deathRecordId) ?? null;
}
