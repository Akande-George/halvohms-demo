/**
 * The patient chart: everything about one patient in one call, for the chart
 * page's tabs. Applies minimum access:
 *  - records from other facilities only show if the patient consented to
 *    sharing across facilities;
 *  - each section only shows if the role may see it (e.g. a doctor sees
 *    results but not invoices; an HMO rep sees cover and claims, not notes).
 */
import type {
  Appointment,
  Claim,
  Condition,
  Consent,
  Coverage,
  DiagnosticReport,
  DocumentReference,
  Encounter,
  ID,
  InsurancePlan,
  Invoice,
  MedicationDispense,
  MedicationRequest,
  Observation,
  Patient,
  Payer,
  ServiceRequest,
} from "@/lib/types";
import { can } from "@/lib/permissions";
import { allowedFacilityIds, hasActiveBreakGlass, payerRestriction } from "./access";
import { activeOnly, findRecord, listRecords } from "./records";
import { getPatient } from "./patients";
import { requireUser } from "./session";

export interface CoverageDetail {
  coverage: Coverage;
  payer: Payer;
  plan: InsurancePlan;
}

export interface ResultDetail {
  report: DiagnosticReport;
  request?: ServiceRequest;
  observations: Observation[];
}

export interface PatientChart {
  patient: Patient;
  coverages: CoverageDetail[];
  consents: Consent[];
  appointments: Appointment[];
  encounters: Encounter[];
  vitals: Observation[];
  conditions: Condition[];
  orders: ServiceRequest[];
  results: ResultDetail[];
  prescriptions: MedicationRequest[];
  dispenses: MedicationDispense[];
  invoices: Invoice[];
  claims: Claim[];
  documents: DocumentReference[];
  /** False when the patient has not agreed to share records between facilities */
  sharedAcrossFacilities: boolean;
  /** Records hidden because they belong to facilities the user cannot see */
  hiddenRecordCount: number;
  /** True for HMO reps, who only get cover and claims */
  limitedView: boolean;
  /** Display names for ids the chart refers to (staff, wards, facilities, payers) */
  names: Record<ID, string>;
  /** True if the user is in this record through break-glass emergency access */
  emergencyAccess: boolean;
}

/** Names for every staff member, ward, facility and payer, so the chart can show "Dr Kehinde Oyelaran" instead of an id. */
function lookupNames(): Record<ID, string> {
  const names: Record<ID, string> = {};
  for (const p of listRecords("practitioners")) names[p.id] = [p.name.prefix, p.name.given, p.name.family].filter(Boolean).join(" ");
  for (const w of listRecords("wards")) names[w.id] = w.name;
  for (const f of listRecords("facilities")) names[f.id] = f.name;
  for (const p of listRecords("payers")) names[p.id] = p.name;
  return names;
}

const newestFirst = <T>(key: (row: T) => string) => (a: T, b: T) => key(b).localeCompare(key(a));

export function getPatientChart(patientId: ID): PatientChart {
  const patient = getPatient(patientId); // access check + audit entry
  const user = requireUser();
  const names = lookupNames();
  // In through break-glass if the patient is not registered at any of the user's facilities
  const emergencyAccess = !payerRestriction(user) && !patient.mrns.some((m) => allowedFacilityIds(user).includes(m.facilityId)) && hasActiveBreakGlass(user.id, patientId);
  const role = user.role;
  const payerId = payerRestriction(user);

  const shared = activeOnly(listRecords("consents")).some(
    (c) => c.patientId === patientId && c.purpose === "share-across-facilities" && c.consentStatus === "active",
  );
  const myFacilities = allowedFacilityIds(user);
  let hidden = 0;
  /** Keep a record if it is from one of my facilities, or the patient allows sharing. */
  const visible = <T extends { facilityId: ID | null; patientId: ID; recordStatus: string }>(rows: T[]): T[] =>
    rows.filter((r) => {
      if (r.patientId !== patientId || r.recordStatus !== "active") return false;
      // Break-glass shows the whole record: that is the point of emergency access
      const ok = shared || emergencyAccess || payerId !== null || r.facilityId === null || myFacilities.includes(r.facilityId);
      if (!ok) hidden += 1;
      return ok;
    });

  const coverages = activeOnly(listRecords("coverages"))
    .filter((c) => c.patientId === patientId && (!payerId || c.payerId === payerId))
    .map((coverage) => ({ coverage, payer: findRecord("payers", coverage.payerId)!, plan: findRecord("insurancePlans", coverage.planId)! }));
  const claims = visible(listRecords("claims")).filter((c) => !payerId || c.payerId === payerId).sort(newestFirst((c) => c.createdAt));

  // HMO reps: identity, cover and their own claims only
  if (payerId) {
    return {
      patient, coverages, claims,
      consents: [], appointments: [], encounters: [], vitals: [], conditions: [], orders: [], results: [],
      prescriptions: [], dispenses: [], invoices: [], documents: [],
      sharedAcrossFacilities: shared, hiddenRecordCount: 0, limitedView: true, names, emergencyAccess: false,
    };
  }

  const clinical = can(role, "encounters", "view");
  const observations = visible(listRecords("observations"));
  const reports = can(role, "lab-results", "view") || can(role, "imaging", "view") ? visible(listRecords("diagnosticReports")) : [];
  const requests = visible(listRecords("serviceRequests"));

  return {
    patient,
    coverages,
    consents: can(role, "consent", "view") ? listRecords("consents").filter((c) => c.patientId === patientId).sort(newestFirst((c) => c.givenAt)) : [],
    appointments: visible(listRecords("appointments")).sort(newestFirst((a) => a.start)),
    encounters: clinical ? visible(listRecords("encounters")).sort(newestFirst((e) => e.periodStart)) : [],
    vitals: can(role, "vitals", "view") ? observations.filter((o) => o.category === "vital-signs").sort(newestFirst((o) => o.effectiveAt)) : [],
    conditions: can(role, "diagnoses", "view") ? visible(listRecords("conditions")).sort(newestFirst((c) => c.createdAt)) : [],
    orders: clinical ? requests.sort(newestFirst((r) => r.requestedAt)) : [],
    results: reports
      .map((report) => ({
        report,
        request: requests.find((r) => r.id === report.serviceRequestId),
        observations: observations.filter((o) => report.resultObservationIds.includes(o.id)),
      }))
      .sort(newestFirst((r) => r.report.createdAt)),
    prescriptions: can(role, "prescriptions", "view") ? visible(listRecords("medicationRequests")).sort(newestFirst((m) => m.authoredAt)) : [],
    dispenses: can(role, "prescriptions", "view") ? visible(listRecords("medicationDispenses")).sort(newestFirst((d) => d.handedOverAt)) : [],
    invoices: can(role, "billing", "view") ? visible(listRecords("invoices")).sort(newestFirst((i) => i.createdAt)) : [],
    claims: can(role, "claims", "view") ? claims : [],
    documents: clinical ? visible(listRecords("documents")).sort(newestFirst((d) => d.createdAt)) : [],
    sharedAcrossFacilities: shared,
    hiddenRecordCount: hidden,
    limitedView: false,
    names,
    emergencyAccess,
  };
}
