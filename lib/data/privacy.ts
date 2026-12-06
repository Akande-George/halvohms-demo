/**
 * Privacy under the Nigeria Data Protection Act 2023:
 * consent records by purpose, and the data subject access view
 * (what we hold about a person, who has looked at it, who we share it with).
 */
import type { AuditEvent, Consent, ConsentPurpose, ID, Payer } from "@/lib/types";
import { nowIso } from "@/lib/utils/time";
import { assertCan, requireFacility } from "./access";
import { getPatientAccessLog, logAudit } from "./audit";
import { NotFoundError, RuleError } from "./errors";
import { activeOnly, findRecord, listRecords, updateRecord } from "./records";
import { addConsentRecord, getPatient, patientName } from "./patients";
import type { Patient } from "@/lib/types";

export const CONSENT_PURPOSE_LABELS: Record<ConsentPurpose, string> = {
  treatment: "Treatment and care",
  "share-with-hmo": "Share bills and diagnoses with my HMO or NHIA",
  "share-across-facilities": "Share my records between Al-Iradat facilities",
  "sms-reminders": "Appointment and medication reminders by SMS",
  research: "Use of anonymised data for research",
};

export function getConsents(patientId: ID): Consent[] {
  assertCan("consent", "view");
  return listRecords("consents").filter((c) => c.patientId === patientId).sort((a, b) => b.givenAt.localeCompare(a.givenAt));
}

export function hasConsent(patientId: ID, purpose: ConsentPurpose): boolean {
  return activeOnly(listRecords("consents")).some((c) => c.patientId === patientId && c.purpose === purpose && c.consentStatus === "active");
}

export function recordConsent(patientId: ID, purpose: ConsentPurpose, method: Consent["method"], facilityId?: ID): void {
  const user = assertCan("consent", "create");
  getPatient(patientId);
  if (hasConsent(patientId, purpose)) throw new RuleError("This consent is already on record.");
  addConsentRecord(patientId, purpose, method, requireFacility(facilityId), user.id);
  logAudit({ action: "create", resourceType: "Consent", patientId, summary: `Consent given: ${CONSENT_PURPOSE_LABELS[purpose]}` });
}

/** Withdrawing consent keeps the record (with the date) instead of deleting it. */
export function withdrawConsent(consentId: ID): Consent {
  const user = assertCan("consent", "update");
  const consent = findRecord("consents", consentId);
  if (!consent) throw new NotFoundError("Consent", consentId);
  if (consent.purpose === "treatment") throw new RuleError("Consent to treatment cannot be withdrawn here. Discuss discharge or transfer with the care team.");
  const updated = updateRecord("consents", consentId, { consentStatus: "withdrawn", withdrawnAt: nowIso() }, user.id);
  logAudit({ action: "status-change", resourceType: "Consent", resourceId: consentId, patientId: consent.patientId, summary: `Consent withdrawn: ${CONSENT_PURPOSE_LABELS[consent.purpose]}` });
  return updated;
}

export interface DataSubjectAccessReport {
  patient: Patient;
  generatedAt: string;
  /** How many records of each kind we hold */
  recordCounts: Record<string, number>;
  consents: Consent[];
  /** Organisations outside the group that receive data (the patient's HMOs) */
  sharedWith: Payer[];
  facilityNames: string[];
  accessLog: AuditEvent[];
}

/**
 * Everything a patient may ask to see about their data. Producing it is
 * itself logged as an export.
 */
export function getDataSubjectAccessReport(patientId: ID): DataSubjectAccessReport {
  assertCan("consent", "view");
  const patient = getPatient(patientId);
  const count = <T extends { patientId: ID }>(rows: T[]) => rows.filter((r) => r.patientId === patientId).length;
  const recordCounts: Record<string, number> = {
    Encounters: count(listRecords("encounters")),
    "Vital signs and results": count(listRecords("observations")),
    Diagnoses: count(listRecords("conditions")),
    "Lab and imaging orders": count(listRecords("serviceRequests")),
    Prescriptions: count(listRecords("medicationRequests")),
    Invoices: count(listRecords("invoices")),
    Payments: count(listRecords("payments")),
    "Insurance claims": count(listRecords("claims")),
    Documents: count(listRecords("documents")),
  };
  const payerIds = new Set(activeOnly(listRecords("coverages")).filter((c) => c.patientId === patientId).map((c) => c.payerId));
  logAudit({ action: "export", resourceType: "Patient", resourceId: patientId, patientId, summary: `Produced data subject access report for ${patientName(patient)}` });
  return {
    patient,
    generatedAt: nowIso(),
    recordCounts,
    consents: listRecords("consents").filter((c) => c.patientId === patientId),
    sharedWith: listRecords("payers").filter((p) => payerIds.has(p.id)),
    facilityNames: patient.mrns.map((m) => findRecord("facilities", m.facilityId)?.name ?? m.facilityId),
    accessLog: getPatientAccessLog(patientId),
  };
}
