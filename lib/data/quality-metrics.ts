/**
 * The quality dashboard: a few measures of whether patients are getting
 * timely, safe care, worked out from records the hospital already keeps.
 *
 * Only counts and averages are returned, never clinical detail, so the
 * quality officer sees how care is going without reading anyone's notes.
 */
import type { FacilityScope, QualityCaseKind } from "@/lib/types";
import { lagosDate } from "@/lib/utils/time";
import { assertCan, inFacilities, resolveScope } from "./access";
import { activeOnly, listRecords } from "./records";
import { latestNews2Score } from "./ward-round";

export interface QualityMeasure {
  key: string;
  label: string;
  /** The headline number, ready to show */
  value: string;
  /** One line explaining it */
  detail: string;
  /** ok = on target; warn = needs a look; danger = act now */
  tone: "ok" | "warn" | "danger";
}

export interface QualityDashboard {
  measures: QualityMeasure[];
  /** Open (not closed) cases by kind */
  openCases: Record<QualityCaseKind, number>;
  severeOpen: number;
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Targets used to colour the measures */
const TARGET_WAIT_MINUTES = 60;
const TARGET_LAB_HOURS = 24;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function getQualityDashboard(scope?: FacilityScope): QualityDashboard {
  assertCan("quality", "view");
  const ids = resolveScope(scope);
  const here = <T extends { facilityId: string | null }>(rows: T[]) => rows.filter((r) => inFacilities(r.facilityId, ids));
  const now = Date.now();
  const today = lagosDate();

  // 1. Outpatient waiting: patients checked in today and not yet with a doctor
  const encounters = here(activeOnly(listRecords("encounters")));
  const waiting = encounters.filter((e) => e.class !== "IMP" && lagosDate(e.periodStart) === today && (e.encounterStatus === "arrived" || e.encounterStatus === "triaged"));
  const waits = waiting.map((e) => (now - Date.parse(e.periodStart)) / 60_000);
  const longWaits = waits.filter((m) => m > TARGET_WAIT_MINUTES).length;
  const averageWait = waits.length ? Math.round(waits.reduce((a, b) => a + b, 0) / waits.length) : 0;

  // 2. Medicines on the wards: doses not given in the last 24 hours, and doses overdue now
  const doses = here(activeOnly(listRecords("medicationAdministrations")));
  const notGiven = doses.filter((d) => ["missed", "refused", "held"].includes(d.adminStatus) && d.note !== "Patient discharged" && Date.parse(d.scheduledAt) <= now && now - Date.parse(d.scheduledAt) < DAY).length;
  const overdue = doses.filter((d) => d.adminStatus === "due" && Date.parse(d.scheduledAt) < now - HOUR).length;

  // 3. Deteriorating inpatients: early warning score (NEWS2) of 5 or more
  const inpatients = encounters.filter((e) => e.class === "IMP" && e.hospitalisation && !e.hospitalisation.dischargedAt);
  const scores = inpatients.map((e) => latestNews2Score(e.id)).filter((s): s is number => s !== undefined);
  const raised = scores.filter((s) => s >= 5).length;
  const high = scores.filter((s) => s >= 7).length;

  // 4. Lab results waiting more than 24 hours to be authorised
  const slowLabs = here(activeOnly(listRecords("serviceRequests"))).filter(
    (r) => r.category === "laboratory" && r.stage !== "authorised" && r.stage !== "cancelled" && now - Date.parse(r.requestedAt) > TARGET_LAB_HOURS * HOUR,
  ).length;

  // 5. Readmissions: admitted again within 30 days of going home
  const stays = encounters.filter((e) => e.class === "IMP" && e.hospitalisation);
  const recentAdmissions = stays.filter((e) => now - Date.parse(e.hospitalisation!.admittedAt) < 30 * DAY);
  const readmitted = recentAdmissions.filter((e) =>
    stays.some((prev) => {
      const out = prev.hospitalisation?.dischargedAt;
      return prev.id !== e.id && prev.patientId === e.patientId && !!out && out < e.hospitalisation!.admittedAt && Date.parse(e.hospitalisation!.admittedAt) - Date.parse(out) < 30 * DAY;
    }),
  ).length;

  // 6. Insurance claims rejected (of those submitted in the last 90 days)
  const claims = here(activeOnly(listRecords("claims"))).filter((c) => c.submittedAt && now - Date.parse(c.submittedAt) < 90 * DAY);
  const rejected = claims.filter((c) => c.claimStatus === "rejected").length;
  const rejectRate = claims.length ? Math.round((rejected / claims.length) * 100) : 0;

  // Open cases in the incident and feedback log
  const cases = here(activeOnly(listRecords("qualityCases"))).filter((c) => c.caseStatus !== "closed");
  const openCases: Record<QualityCaseKind, number> = { incident: 0, complaint: 0, compliment: 0, suggestion: 0 };
  for (const c of cases) openCases[c.kind] += 1;
  const severeOpen = cases.filter((c) => c.severity === "severe").length;

  const measures: QualityMeasure[] = [
    {
      key: "waiting",
      label: "Waiting over an hour",
      value: String(longWaits),
      detail: waits.length ? `${plural(waits.length, "patient")} waiting now, average ${averageWait} min` : "Nobody waiting right now",
      tone: longWaits === 0 ? "ok" : longWaits > 3 ? "danger" : "warn",
    },
    {
      key: "medicines",
      label: "Ward doses not given",
      value: String(notGiven),
      detail: `In the last 24 hours (missed, refused or held). ${plural(overdue, "dose")} overdue now.`,
      tone: notGiven + overdue === 0 ? "ok" : overdue > 0 ? "danger" : "warn",
    },
    {
      key: "news2",
      label: "Inpatients with a raised warning score",
      value: String(raised),
      detail: `NEWS2 of 5 or more, ${high} of them 7 or more (urgent review). ${plural(inpatients.length, "inpatient")} in total.`,
      tone: high > 0 ? "danger" : raised > 0 ? "warn" : "ok",
    },
    {
      key: "labs",
      label: "Lab results waiting over 24 hours",
      value: String(slowLabs),
      detail: "Ordered more than a day ago and not yet authorised",
      tone: slowLabs === 0 ? "ok" : slowLabs > 5 ? "danger" : "warn",
    },
    {
      key: "readmissions",
      label: "Readmitted within 30 days",
      value: String(readmitted),
      detail: `Of ${plural(recentAdmissions.length, "admission")} in the last 30 days`,
      tone: readmitted === 0 ? "ok" : "warn",
    },
    {
      key: "claims",
      label: "Claims rejected",
      value: `${rejectRate}%`,
      detail: `${rejected} of ${plural(claims.length, "claim")} submitted in the last 90 days`,
      tone: rejectRate <= 5 ? "ok" : rejectRate > 15 ? "danger" : "warn",
    },
  ];
  return { measures, openCases, severeOpen };
}
