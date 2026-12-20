/**
 * Patient documents: uploaded scans and files, medical reports and sick notes,
 * and the print view for any letter in the record.
 */
import type { DocumentAttachment, DocumentKind, DocumentReference, Facility, ID, Patient, Practitioner } from "@/lib/types";
import { can } from "@/lib/permissions";
import { richTextLength, richTextToPlain } from "@/lib/utils/rich-text";
import { ageInYears, formatDate, lagosDate } from "@/lib/utils/time";
import { assertCan, assertPatientAccess, requireFacility } from "./access";
import { logAudit } from "./audit";
import { PAPERWORK_KINDS, type PatientChart } from "./chart";
import { NotFoundError, PermissionError, RuleError } from "./errors";
import { referralPrintInfo, type ReferralPrintInfo } from "./external-referrals";
import { mrnAt, patientName } from "./patients";
import { findRecord, insertRecord, setRecordStatus } from "./records";
import { requireUser } from "./session";
import { staffName } from "./staff";
import { storageBytesUsed } from "./store";

export const UPLOAD_TYPES: Record<string, string> = {
  "application/pdf": "PDF",
  "image/jpeg": "JPEG image",
  "image/png": "PNG image",
  "image/webp": "WebP image",
};
/** The demo keeps files in the browser, which only holds about 5 MB in all */
export const MAX_UPLOAD_BYTES = 400 * 1024;
const STORAGE_BUDGET_BYTES = 4.5 * 1024 * 1024;

export const DOCUMENT_KIND_LABEL: Record<DocumentKind, string> = {
  "referral-letter": "Referral letter",
  "consent-form": "Consent form",
  "discharge-summary": "Discharge summary",
  "ambulance-handover": "Ambulance handover",
  "death-certificate": "Medical certificate of cause of death",
  "medical-report": "Medical report",
  "sick-note": "Sick note",
  "external-result": "Result from another provider",
  scan: "Scanned document",
  other: "Document",
};

export interface UploadInput {
  title: string;
  kind: DocumentKind;
  note?: string;
  file: DocumentAttachment;
}

/** Front desk, records and clinicians can attach files to a patient's record. */
export function canUploadDocuments(user: Practitioner): boolean {
  return can(user, "clinical-notes", "create") || can(user, "patients", "update");
}

export function uploadDocument(patientId: ID, input: UploadInput): DocumentReference {
  const user = requireUser();
  if (!canUploadDocuments(user)) throw new PermissionError("Your role cannot add documents.");
  const patient = findRecord("patients", patientId);
  if (!patient) throw new NotFoundError("Patient", patientId);
  assertPatientAccess(patient);
  const facilityId = requireFacility();
  const { file } = input;
  if (!input.title.trim()) throw new RuleError("Give the document a title.");
  if (!UPLOAD_TYPES[file.contentType]) throw new RuleError("Upload a PDF, JPEG, PNG or WebP file.");
  if (!file.dataUrl.startsWith(`data:${file.contentType};base64,`)) throw new RuleError("The file could not be read. Try again.");
  if (file.sizeBytes > MAX_UPLOAD_BYTES) throw new RuleError(`The demo takes files up to ${Math.round(MAX_UPLOAD_BYTES / 1024)} KB. This one is ${Math.ceil(file.sizeBytes / 1024)} KB.`);
  // A data URL takes about 1.4 times the file size, and the browser stores 2 bytes a character
  if (storageBytesUsed() + file.dataUrl.length * 2 > STORAGE_BUDGET_BYTES) throw new RuleError("This browser's demo storage is nearly full. Use a smaller file, or reset the demo data.");

  const doc = insertRecord(
    "documents",
    { resourceType: "DocumentReference", patientId, facilityId, title: input.title.trim(), kind: input.kind, body: input.note?.trim() || `Uploaded ${UPLOAD_TYPES[file.contentType]}: ${file.fileName}`, attachment: file },
    user.id,
    "doc",
  );
  logAudit({ action: "create", resourceType: "DocumentReference", resourceId: doc.id, patientId, facilityId, summary: `Uploaded ${file.fileName} (${DOCUMENT_KIND_LABEL[input.kind]})` });
  return doc;
}

/** Mark a document as filed in error. It stays in the record, hidden from lists. */
export function markDocumentInError(id: ID, reason: string): DocumentReference {
  const user = requireUser();
  if (!canUploadDocuments(user)) throw new PermissionError("Your role cannot change documents.");
  const doc = findRecord("documents", id);
  if (!doc) throw new NotFoundError("Document", id);
  const patient = findRecord("patients", doc.patientId);
  if (patient) assertPatientAccess(patient);
  if (richTextLength(reason) < 5) throw new RuleError("Say why this document was filed in error.");
  const updated = setRecordStatus("documents", id, "entered-in-error", user.id);
  logAudit({ action: "update", resourceType: "DocumentReference", resourceId: id, patientId: doc.patientId, facilityId: doc.facilityId, summary: `Marked "${doc.title}" as filed in error`, reason: reason.trim() });
  return updated;
}

// ─── Medical reports and sick notes ─────────────────────────────────────

export interface ReportDraftInput {
  kind: "medical-report" | "sick-note";
  /** Who the letter is for, e.g. "The HR manager, Dangote Cement" */
  recipient: string;
  /** Why it is written, e.g. "Requested by the patient for his employer" */
  purpose: string;
  /** Sick notes: days off work, from today */
  daysOff?: number;
}

/** A first draft of a medical report or sick note, from the chart. The doctor edits it before saving. */
export function draftMedicalReport(chart: PatientChart, input: ReportDraftInput): { title: string; body: string } {
  const p = chart.patient;
  const name = patientName(p);
  const pronoun = p.gender === "female" ? "She" : p.gender === "male" ? "He" : "They";
  const diagnoses = [...new Set(chart.conditions.filter((c) => c.clinicalStatus === "active").map((c) => `${c.code.display} (ICD-10 ${c.code.code})`))];
  const lastVisit = chart.encounters[0];
  const medicines = chart.prescriptions.filter((m) => m.requestStatus === "active").map((m) => `${m.medication.display} ${m.dose} ${m.frequency}`);
  const dear = `To: ${input.recipient.trim() || "Whom it may concern"}`;
  const intro = `Re: ${name}, ${ageInYears(p.birthDate)} years (date of birth ${formatDate(p.birthDate)})`;

  if (input.kind === "sick-note") {
    const days = Math.max(1, Math.min(30, input.daysOff ?? 3));
    const until = new Date(Date.now() + (days - 1) * 86_400_000);
    return {
      title: `Sick note: ${days} ${days === 1 ? "day" : "days"} off work`,
      body: [dear, intro, "", `This is to confirm that ${name} was seen at this hospital on ${formatDate(lastVisit?.periodStart ?? lagosDate())}${lastVisit ? ` for ${lastVisit.reason.toLowerCase()}` : ""}.`, `${pronoun} ${pronoun === "They" ? "are" : "is"} not fit for work for ${days} ${days === 1 ? "day" : "days"}, from ${formatDate(lagosDate())} to ${formatDate(lagosDate(until))} inclusive, and should return to work after that if well.`, "", input.purpose.trim()].filter((l, i, a) => l !== "" || a[i - 1] !== "").join("\n").trim(),
    };
  }

  return {
    title: "Medical report",
    body: [
      dear,
      intro,
      "",
      input.purpose.trim() ? `This report was requested: ${input.purpose.trim()}` : "",
      `${name} has been under our care since ${formatDate(chart.encounters.at(-1)?.periodStart ?? p.createdAt)}, with ${chart.encounters.length} ${chart.encounters.length === 1 ? "visit" : "visits"} on record.`,
      diagnoses.length ? `Current diagnoses: ${diagnoses.join("; ")}.` : "There are no active diagnoses on record.",
      medicines.length ? `Current treatment: ${medicines.join("; ")}.` : "",
      lastVisit ? `Most recent visit: ${formatDate(lastVisit.periodStart)}, ${lastVisit.reason.toLowerCase()}.${lastVisit.soap?.plan ? ` Plan: ${richTextToPlain(lastVisit.soap.plan).split("\n")[0]}` : ""}` : "",
      "",
      `${pronoun} ${pronoun === "They" ? "remain" : "remains"} under follow-up. Please contact the hospital if you need more information. This report was released with the patient's consent.`,
    ]
      .filter((line, i, all) => line !== "" || (i > 0 && all[i - 1] !== ""))
      .join("\n")
      .trim(),
  };
}

/** Save a doctor's report or sick note into the record. */
export function saveMedicalReport(patientId: ID, input: { kind: "medical-report" | "sick-note"; title: string; body: string }): DocumentReference {
  const user = assertCan("clinical-notes", "create");
  const patient = findRecord("patients", patientId);
  if (!patient) throw new NotFoundError("Patient", patientId);
  assertPatientAccess(patient);
  const facilityId = requireFacility();
  // The letter may be rich text: count only the words people can see
  if (richTextLength(input.body) < 40) throw new RuleError("The report is too short. Check the draft before saving.");
  const doc = insertRecord("documents", { resourceType: "DocumentReference", patientId, facilityId, title: input.title.trim() || DOCUMENT_KIND_LABEL[input.kind], kind: input.kind, body: input.body.trim() }, user.id, "doc");
  logAudit({ action: "create", resourceType: "DocumentReference", resourceId: doc.id, patientId, facilityId, summary: `Wrote ${DOCUMENT_KIND_LABEL[input.kind].toLowerCase()}` });
  return doc;
}

// ─── Print view ─────────────────────────────────────────────────────────

export interface PrintableDocument {
  document: DocumentReference;
  patient: Patient;
  patientName: string;
  mrn?: string;
  facility: Facility;
  author?: { name: string; title: string; licence?: string };
  /** For a referral letter: who it is addressed to, how urgent, and why */
  referral?: ReferralPrintInfo;
}

/** Everything a printed letter needs. Opening it counts as reading the record. */
export function getPrintableDocument(id: ID): PrintableDocument {
  const doc = findRecord("documents", id);
  if (!doc || doc.recordStatus !== "active") throw new NotFoundError("Document", id);
  const patient = findRecord("patients", doc.patientId);
  if (!patient) throw new NotFoundError("Patient", doc.patientId);
  const user = assertPatientAccess(patient);
  const clinical = can(user, "encounters");
  // Front desk prints paperwork it filed, never clinical letters (minimum access)
  if (!clinical && !(can(user, "patients", "update") && PAPERWORK_KINDS.includes(doc.kind))) throw new PermissionError("Your role cannot open this document.");
  if (doc.cosign?.status === "pending") throw new RuleError("This summary was written by a resident and is waiting for the supervising attending to co-sign it. It can be printed once signed.");
  const facility = findRecord("facilities", doc.facilityId);
  if (!facility) throw new NotFoundError("Facility", doc.facilityId);
  const author = findRecord("practitioners", doc.createdBy);
  logAudit({ action: "read", resourceType: "DocumentReference", resourceId: id, patientId: patient.id, facilityId: doc.facilityId, summary: `Opened "${doc.title}" to print` });
  return {
    document: doc,
    patient,
    patientName: patientName(patient),
    mrn: mrnAt(patient, doc.facilityId),
    facility,
    referral: doc.kind === "referral-letter" && doc.serviceRequestId ? referralPrintInfo(doc.serviceRequestId) : undefined,
    author: author ? { name: staffName(author), title: author.title, licence: author.licence ? (author.licence.number.startsWith(author.licence.regulator) ? `Licence ${author.licence.number}` : `${author.licence.regulator} licence ${author.licence.number}`) : undefined } : undefined,
  };
}
