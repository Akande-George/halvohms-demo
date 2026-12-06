/**
 * Imaging work list for radiographers: scan the patient (the study is
 * "acquired"), write the report, then a licensed person signs it off.
 *
 * Each order is a FHIR ServiceRequest with an accession number from the
 * moment it is ordered. When the study is acquired we give it a DICOM Study
 * Instance UID, so a real PACS can later attach its images to the same study.
 */
import type { DiagnosticReport, FacilityScope, ImagingTest, ServiceRequest } from "@/lib/types";
import { IMAGING_TESTS } from "@/lib/codes/procedures";
import { lagosDate } from "@/lib/utils/time";
import { assertCan, assertFacilityAccess } from "./access";
import { logAudit } from "./audit";
import { NotFoundError, RuleError } from "./errors";
import { patientBrief, type PatientBrief } from "./front-office";
import { getImagingQueue } from "./orders";
import { activeOnly, findRecord, listRecords, updateRecord } from "./records";
import { staffName } from "./staff";

/** Which tab of the imaging board an order sits in. */
export type ImagingStep = "scan" | "report" | "authorise" | "done";

export interface ImagingWorkItem {
  request: ServiceRequest;
  step: ImagingStep;
  patient: PatientBrief;
  test: ImagingTest;
  orderedBy: string;
  ageMinutes: number;
  report?: DiagnosticReport;
  reportedBy?: string;
  authorisedBy?: string;
}

const STEP: Record<string, ImagingStep> = { ordered: "scan", "in-progress": "report", resulted: "authorise", authorised: "done" };

/** DICOM modality codes in plain words. */
export const MODALITY_LABEL: Record<ImagingTest["modality"], string> = {
  CR: "X-ray",
  US: "Ultrasound",
  CT: "CT",
  MR: "MRI",
  MG: "Mammography",
  XA: "Angiography",
};

/**
 * A DICOM UID made only of digits and dots. "2.25." followed by a large
 * number is the DICOM-approved way to make a UID without a registered root.
 */
export function newStudyInstanceUid(): string {
  const part = () => Math.floor(Math.random() * 900_000_000 + 100_000_000);
  return `2.25.${part()}${part()}${part()}`;
}

const nameOf = (id?: string) => {
  const p = id ? findRecord("practitioners", id) : undefined;
  return p ? staffName(p) : undefined;
};

/** Everything waiting in imaging, plus what was signed off today. Most urgent first. */
export function getImagingWorklist(filter: { scope?: FacilityScope } = {}): ImagingWorkItem[] {
  const requests = getImagingQueue({ scope: filter.scope, stages: ["ordered", "in-progress", "resulted", "authorised"] });
  const reports = activeOnly(listRecords("diagnosticReports"));
  const today = lagosDate();
  const now = Date.now();
  const items: ImagingWorkItem[] = [];
  for (const request of requests) {
    const test = IMAGING_TESTS.find((t) => t.code === request.code.code);
    const patient = findRecord("patients", request.patientId);
    if (!test || !patient) continue;
    const report = reports.find((r) => r.serviceRequestId === request.id);
    // Signed-off studies only stay on the board for the day they were signed
    if (request.stage === "authorised" && (!report?.authorisedAt || lagosDate(report.authorisedAt) !== today)) continue;
    items.push({
      request,
      step: STEP[request.stage],
      patient: patientBrief(patient, request.facilityId),
      test,
      orderedBy: nameOf(request.requesterId) ?? "",
      ageMinutes: Math.max(0, Math.round((now - Date.parse(request.requestedAt)) / 60_000)),
      report,
      reportedBy: nameOf(report?.performerId),
      authorisedBy: nameOf(report?.authorisedBy),
    });
  }
  return items;
}

/** The radiographer has scanned the patient: mark the study as taken and give it its DICOM UID. */
export function acquireImagingStudy(id: string): ServiceRequest {
  const user = assertCan("imaging", "update");
  const request = findRecord("serviceRequests", id);
  if (!request || request.category !== "imaging") throw new NotFoundError("Imaging order", id);
  assertFacilityAccess(user, request.facilityId, "This order");
  if (request.stage !== "ordered") throw new RuleError("This study has already been done.");
  const imaging = { ...request.imaging!, studyInstanceUid: request.imaging?.studyInstanceUid ?? newStudyInstanceUid() };
  const updated = updateRecord("serviceRequests", id, { stage: "in-progress", imaging }, user.id);
  logAudit({ action: "status-change", resourceType: "ImagingStudy", resourceId: id, patientId: request.patientId, facilityId: request.facilityId, summary: `Acquired ${request.code.display} (accession ${imaging.accessionNumber})` });
  return updated;
}
