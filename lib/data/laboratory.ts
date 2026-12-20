/**
 * Ready-to-show rows for the Laboratory page.
 *
 * The work itself is done by collectSample, rejectSample, enterLabResult and
 * authoriseResult in orders.ts. This file adds what the screen needs: the
 * patient, the test's units and ranges, who ordered it, and whether it is
 * past its promised turnaround time.
 */
import type { DiagnosticReport, FacilityScope, LabTest, Observation, ServiceRequest } from "@/lib/types";
import { findLabTest } from "./lab-catalogue";
import { lagosDate } from "@/lib/utils/time";
import { patientBrief, type PatientBrief } from "./front-office";
import { getLabQueue } from "./orders";
import { activeOnly, findRecord, listRecords } from "./records";
import { staffName } from "./staff";

/** Which column of the lab board an order sits in. */
export type LabStep = "collect" | "enter" | "authorise" | "done";

export interface LabWorkItem {
  request: ServiceRequest;
  step: LabStep;
  patient: PatientBrief;
  test: LabTest;
  orderedBy: string;
  /** Minutes since the doctor ordered it */
  ageMinutes: number;
  /** Past the turnaround time promised for its priority */
  overdue: boolean;
  /** The first result (the only one for a single-result test) */
  observation?: Observation;
  /** Every result, in the test's field order (several for a panel such as a full blood count) */
  observations: Observation[];
  report?: DiagnosticReport;
  enteredBy?: string;
  authorisedBy?: string;
}

const STEP: Record<string, LabStep> = {
  ordered: "collect",
  "sample-collected": "enter",
  "in-progress": "enter",
  resulted: "authorise",
  authorised: "done",
};

/** Promised turnaround: stat within an hour, urgent within 4 hours, routine as the test says. */
function turnaroundMinutes(request: ServiceRequest, test: LabTest): number {
  if (request.priority === "stat") return 60;
  if (request.priority === "urgent") return Math.min(test.turnaroundHours * 60, 240);
  return test.turnaroundHours * 60;
}

const nameOf = (id?: string) => {
  const p = id ? findRecord("practitioners", id) : undefined;
  return p ? staffName(p) : undefined;
};

/** Everything waiting in the lab, plus what was signed off today. Most urgent first. */
export function getLabWorklist(filter: { scope?: FacilityScope } = {}): LabWorkItem[] {
  const requests = getLabQueue({ scope: filter.scope, stages: ["ordered", "sample-collected", "in-progress", "resulted", "authorised"] });
  const reports = activeOnly(listRecords("diagnosticReports"));
  const today = lagosDate();
  const now = Date.now();
  const items: LabWorkItem[] = [];

  for (const request of requests) {
    // Point-of-care tests are done at the bedside, not by the lab
    if (request.pointOfCare) continue;
    const test = findLabTest(request.code.code);
    const patient = findRecord("patients", request.patientId);
    if (!test || !patient) continue;
    const report = reports.find((r) => r.serviceRequestId === request.id);
    // Signed-off work only stays on the board for the day it was signed
    if (request.stage === "authorised" && (!report?.authorisedAt || lagosDate(report.authorisedAt) !== today)) continue;
    const observations = (report?.resultObservationIds ?? []).map((id) => findRecord("observations", id)).filter((o): o is Observation => !!o);
    const ageMinutes = Math.max(0, Math.round((now - Date.parse(request.requestedAt)) / 60_000));
    const step = STEP[request.stage];
    items.push({
      request,
      step,
      patient: patientBrief(patient, request.facilityId),
      test,
      orderedBy: nameOf(request.requesterId) ?? "",
      ageMinutes,
      overdue: step !== "done" && ageMinutes > turnaroundMinutes(request, test),
      observation: observations[0],
      observations,
      report,
      enteredBy: nameOf(report?.performerId),
      authorisedBy: nameOf(report?.authorisedBy),
    });
  }
  return items;
}
