/**
 * The ward round: everything the team needs at each bed, one ward at a time.
 * For every patient: early warning score (NEWS2) and vital sign trend,
 * diagnoses, medicines with missed doses, results and pending tests,
 * nursing notes since yesterday, and the last round's plan and open jobs.
 *
 * Saving a review and ticking jobs are in ward-round-actions.ts.
 */
import type { Encounter, FacilityScope, ID, Observation, RoundJob, Ward, WardRoundReview } from "@/lib/types";
import { VITAL_SIGNS } from "@/lib/codes/loinc";
import { findLabTest } from "./lab-catalogue";
import { can, ROLE_LABELS } from "@/lib/permissions";
import { news2, type News2Result } from "@/lib/utils/news2";
import { richTextToPlain } from "@/lib/utils/rich-text";
import { lagosDate } from "@/lib/utils/time";
import { assertCan, assertFacilityAccess, inFacilities, resolveScope } from "./access";
import { logAudit } from "./audit";
import { NotFoundError } from "./errors";
import { patientBrief, type PatientBrief } from "./front-office";
import { activeOnly, findRecord, listRecords } from "./records";
import { staffName } from "./staff";
import { dayOfStay } from "./wards";

const DAY = 86_400_000;
const OVERDUE_MS = 30 * 60_000;
const NOT_GIVEN = ["missed", "refused", "held"];
const nameOf = (id?: ID) => {
  const p = id ? findRecord("practitioners", id) : undefined;
  return p ? staffName(p) : "";
};

/** The vital signs shown in the trend table, in the order a nurse reads them. */
const TREND_SIGNS = [
  ["respiratoryRate", "Breathing", "/min"],
  ["spo2", "SpO₂", "%"],
  ["systolic", "BP systolic", "mmHg"],
  ["heartRate", "Pulse", "/min"],
  ["temperature", "Temp", "°C"],
] as const;

export interface TrendRow {
  label: string;
  unit: string;
  /** Oldest first, at most 4 */
  readings: { at: string; value: number; abnormal: boolean }[];
}

export interface RoundFlag {
  tone: "danger" | "warn" | "info";
  label: string;
}

export interface ReviewView extends WardRoundReview {
  leadName: string;
  teamNames: string[];
}

export interface RoundPatient {
  encounterId: ID;
  bedLabel: string;
  patient: PatientBrief;
  allergies: string[];
  day: number;
  admittedAt: string;
  reason: string;
  attending: string;
  diagnoses: { code: string; display: string; provisional: boolean }[];
  news: News2Result & { at?: string; previous?: number };
  trend: TrendRow[];
  medicines: { name: string; instruction: string; given24h: number; missed24h: number; overdue: number }[];
  /** Doses missed, refused or held in the last 24 hours, with the reason */
  missedDoses: { drug: string; at: string; status: string; note?: string }[];
  results: { name: string; value: string; unit: string; flag?: string; at: string }[];
  pending: { name: string; kind: "lab" | "imaging"; stage: string; at: string }[];
  notes: { at: string; author: string; shift: string; text: string }[];
  lastReview?: ReviewView;
  todayReview?: ReviewView;
  /** Jobs not yet done from any review in this stay */
  openJobs: { reviewId: ID; job: RoundJob; fromDate: string }[];
  flags: RoundFlag[];
}

export interface WardRoundView {
  ward: Ward;
  facilityName: string;
  departmentName: string;
  headName?: string;
  roundDate: string;
  patients: RoundPatient[];
  totals: { patients: number; seen: number; highRisk: number; openJobs: number; goingHome: number };
  /** Clinical staff at this facility who can be listed as present on the round */
  team: { id: ID; name: string; roleLabel: string }[];
  can: { review: boolean; tickJobs: boolean };
}

/** Admissions currently in a bed on this ward, in bed order. */
function admittedOn(wardId: ID): Encounter[] {
  return activeOnly(listRecords("beds"))
    .filter((b) => b.wardId === wardId && b.bedStatus === "occupied" && b.encounterId)
    .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }))
    .map((b) => findRecord("encounters", b.encounterId!))
    .filter((e): e is Encounter => !!e && !!e.hospitalisation && !e.hospitalisation.dischargedAt);
}

function vitalsOf(encounterId: ID): Observation[] {
  return activeOnly(listRecords("observations"))
    .filter((o) => o.encounterId === encounterId && o.category === "vital-signs" && o.valueQuantity)
    .sort((a, b) => a.effectiveAt.localeCompare(b.effectiveAt));
}

/** NEWS2 from the latest reading of each sign, plus the score from the set before. */
function scoreFor(encounterId: ID): RoundPatient["news"] {
  const vitals = vitalsOf(encounterId);
  const latest = (code: string, before?: string) => vitals.filter((o) => o.code.code === code && (!before || o.effectiveAt < before)).at(-1)?.valueQuantity?.value;
  const scoreAt = (before?: string) =>
    news2({
      respiratoryRate: latest(VITAL_SIGNS.respiratoryRate.code, before),
      spo2: latest(VITAL_SIGNS.spo2.code, before),
      systolic: latest(VITAL_SIGNS.systolic.code, before),
      heartRate: latest(VITAL_SIGNS.heartRate.code, before),
      temperature: latest(VITAL_SIGNS.temperature.code, before),
    });
  const now = scoreAt();
  const lastAt = vitals.at(-1)?.effectiveAt;
  // The previous set: readings taken before the latest set's time
  const previous = lastAt ? scoreAt(lastAt) : undefined;
  return { ...now, at: lastAt, previous: previous && previous.measured > 0 ? previous.score : undefined };
}

/**
 * How many current inpatients in scope have a raised NEWS2 (5 or more) and a
 * high one (7 or more). Counts only, never which patient, for the quality
 * dashboard. Needs quality view, and only counts the caller's facilities.
 */
export function countRaisedNews2(scope?: FacilityScope): { inpatients: number; raised: number; high: number } {
  assertCan("quality", "view");
  const ids = resolveScope(scope);
  const stays = activeOnly(listRecords("encounters")).filter((e) => e.class === "IMP" && e.hospitalisation && !e.hospitalisation.dischargedAt && inFacilities(e.facilityId, ids));
  const scores = stays.map((e) => scoreFor(e.id)).filter((n) => n.measured > 0).map((n) => n.score);
  return { inpatients: stays.length, raised: scores.filter((s) => s >= 5).length, high: scores.filter((s) => s >= 7).length };
}

/** The ward round is a clinical tool: it needs inpatient access and clinical notes. */
function assertRoundAccess() {
  const user = assertCan("inpatient", "view");
  assertCan("clinical-notes", "view");
  return user;
}

/** A NEWS2 result with nothing measured, for roles that may not see vital signs. */
const HIDDEN_NEWS: RoundPatient["news"] = { ...news2({}), at: undefined, previous: undefined };

const reviewView = (r: WardRoundReview): ReviewView => ({ ...r, leadName: nameOf(r.leadId), teamNames: r.teamIds.map(nameOf).filter(Boolean) });

/** Wards in scope with how far today's round has got, for choosing where to start. */
export function getWardRoundList(scope?: string): { ward: Ward; facilityName: string; departmentName: string; patients: number; seen: number; highRisk: number }[] {
  const user = assertRoundAccess();
  const seeVitals = can(user, "vitals", "view");
  const ids = resolveScope(scope);
  const today = lagosDate();
  const reviews = activeOnly(listRecords("wardRounds")).filter((r) => r.roundDate === today);
  return activeOnly(listRecords("wards"))
    .filter((w) => ids.includes(w.facilityId))
    .map((ward) => {
      const stays = admittedOn(ward.id);
      return {
        ward,
        facilityName: findRecord("facilities", ward.facilityId)?.name ?? "",
        departmentName: findRecord("departments", ward.departmentId)?.name ?? "",
        patients: stays.length,
        seen: stays.filter((e) => reviews.some((r) => r.encounterId === e.id)).length,
        highRisk: seeVitals ? stays.filter((e) => scoreFor(e.id).score >= 5).length : 0,
      };
    })
    .sort((a, b) => b.patients - a.patients || a.ward.name.localeCompare(b.ward.name));
}

/** Everything for the round on one ward. Opening it is audited for each patient. */
export function getWardRound(wardId: ID): WardRoundView {
  const user = assertRoundAccess();
  const ward = findRecord("wards", wardId);
  if (!ward || ward.recordStatus !== "active") throw new NotFoundError("Ward", wardId);
  assertFacilityAccess(user, ward.facilityId, "That ward");
  const today = lagosDate();
  const now = Date.now();
  const nowIsoString = new Date(now).toISOString();
  const dayAgo = new Date(now - DAY).toISOString();
  const department = findRecord("departments", ward.departmentId);

  const allReviews = activeOnly(listRecords("wardRounds"));
  const allNotes = activeOnly(listRecords("nursingNotes"));
  const allDoses = activeOnly(listRecords("medicationAdministrations"));
  const allRx = activeOnly(listRecords("medicationRequests"));
  const allObs = activeOnly(listRecords("observations"));
  const allOrders = activeOnly(listRecords("serviceRequests"));
  const allConditions = activeOnly(listRecords("conditions"));
  // Each section only shows what this person's role may see
  const see = {
    labs: can(user, "lab-results", "view"),
    rx: can(user, "prescriptions", "view"),
    diagnoses: can(user, "diagnoses", "view"),
    notes: can(user, "nursing-notes", "view"),
    vitals: can(user, "vitals", "view"),
    doses: can(user, "medication-administration", "view"),
    imaging: can(user, "imaging", "view"),
  };

  const patients = admittedOn(ward.id).map((encounter): RoundPatient => {
    const stay = encounter.hospitalisation!;
    const record = findRecord("patients", encounter.patientId)!;
    logAudit({ action: "read", resourceType: "Encounter", resourceId: encounter.id, patientId: record.id, facilityId: encounter.facilityId, summary: "Opened on the ward round" });

    // Vital sign trend: the last 4 readings of each sign
    const vitals = see.vitals ? vitalsOf(encounter.id) : [];
    const trend: TrendRow[] = TREND_SIGNS.map(([key, label, unit]) => ({
      label,
      unit,
      readings: vitals
        .filter((o) => o.code.code === VITAL_SIGNS[key].code)
        .slice(-4)
        .map((o) => ({ at: o.effectiveAt, value: o.valueQuantity!.value, abnormal: !!o.interpretation && o.interpretation !== "N" })),
    }));

    // Medicines and doses over the last 24 hours
    const rx = see.rx ? allRx.filter((m) => m.encounterId === encounter.id && m.requestStatus === "active") : [];
    const doses = see.doses ? allDoses.filter((d) => d.encounterId === encounter.id) : [];
    const recent = doses.filter((d) => d.scheduledAt >= dayAgo && d.scheduledAt <= nowIsoString);
    const isOverdue = (d: (typeof doses)[number]) => d.adminStatus === "due" && Date.parse(d.scheduledAt) < now - OVERDUE_MS;
    const drugName = (id: ID) => {
      const m = allRx.find((r) => r.id === id);
      return m ? `${m.genericName} ${m.strength}` : "Medicine";
    };

    // Results in this stay: the latest of each test
    const labObs = see.labs ? allObs.filter((o) => o.encounterId === encounter.id && o.category === "laboratory").sort((a, b) => b.effectiveAt.localeCompare(a.effectiveAt)) : [];
    const latestPerTest = new Map<string, Observation>();
    for (const o of labObs) if (!latestPerTest.has(o.code.code)) latestPerTest.set(o.code.code, o);
    const results = [...latestPerTest.values()].map((o) => ({
      name: findLabTest(o.code.code)?.shortName ?? o.code.display,
      value: o.valueQuantity ? String(o.valueQuantity.value) : (o.valueString ?? ""),
      unit: o.valueQuantity?.unit ?? "",
      flag: o.interpretation && o.interpretation !== "N" ? o.interpretation : undefined,
      at: o.effectiveAt,
    }));
    const pending = allOrders
      .filter((r) => r.encounterId === encounter.id && (r.category === "laboratory" || r.category === "imaging") && r.stage !== "authorised" && r.stage !== "cancelled")
      .filter((r) => (r.category === "laboratory" ? see.labs : see.imaging))
      .map((r) => ({
        name: r.category === "laboratory" ? (findLabTest(r.code.code)?.shortName ?? r.code.display) : r.code.display,
        kind: r.category === "laboratory" ? ("lab" as const) : ("imaging" as const),
        stage: r.stage,
        at: r.requestedAt,
      }));

    const reviews = allReviews.filter((r) => r.encounterId === encounter.id).sort((a, b) => a.reviewedAt.localeCompare(b.reviewedAt));
    const todayReview = reviews.filter((r) => r.roundDate === today).at(-1);
    const lastReview = reviews.filter((r) => r.roundDate < today).at(-1);
    const openJobs = reviews.flatMap((r) => r.jobs.filter((j) => !j.done).map((job) => ({ reviewId: r.id, job, fromDate: r.roundDate })));
    const news = see.vitals ? scoreFor(encounter.id) : HIDDEN_NEWS;
    const overdue = doses.filter(isOverdue).length;
    const missed = recent.filter((d) => NOT_GIVEN.includes(d.adminStatus));
    const day = dayOfStay(stay.admittedAt);

    // What the team should notice first, most serious first
    const flags: RoundFlag[] = [];
    if (news.score >= 7) flags.push({ tone: "danger", label: `NEWS2 ${news.score}: high risk` });
    else if (news.score >= 5) flags.push({ tone: "danger", label: `NEWS2 ${news.score}: urgent review` });
    else if (news.risk === "low-medium") flags.push({ tone: "warn", label: "One vital sign far from normal" });
    if (news.previous !== undefined && news.score - news.previous >= 2) flags.push({ tone: "warn", label: `NEWS2 up from ${news.previous}` });
    if (overdue) flags.push({ tone: "danger", label: `${overdue} dose${overdue === 1 ? "" : "s"} overdue` });
    if (missed.length) flags.push({ tone: "warn", label: `${missed.length} dose${missed.length === 1 ? "" : "s"} not given in 24 h` });
    if (results.some((r) => r.flag === "HH" || r.flag === "LL")) flags.push({ tone: "danger", label: "Critical result" });
    else if (results.some((r) => r.flag)) flags.push({ tone: "warn", label: "Abnormal result" });
    if (record.allergies.length) flags.push({ tone: "warn", label: "Allergy" });
    if (openJobs.some((j) => j.job.urgent)) flags.push({ tone: "warn", label: "Urgent job open" });
    if (day >= 7) flags.push({ tone: "info", label: `Day ${day}: long stay` });
    const latestReview = todayReview ?? lastReview;
    if (latestReview?.decision === "discharge-today") flags.push({ tone: "info", label: "Going home today" });
    if (latestReview?.escalation === "dnacpr") flags.push({ tone: "info", label: "DNACPR in place" });

    return {
      encounterId: encounter.id,
      bedLabel: findRecord("beds", stay.bedId)?.label ?? "",
      patient: patientBrief(record, encounter.facilityId),
      allergies: record.allergies.map((a) => `${a.substance} (${a.reaction}, ${a.severity})`),
      day,
      admittedAt: stay.admittedAt,
      reason: richTextToPlain(stay.admissionReason), // shown on one line in the round list
      attending: nameOf(encounter.practitionerId),
      diagnoses: see.diagnoses
        ? allConditions
            .filter((c) => c.encounterId === encounter.id && c.clinicalStatus === "active")
            .map((c) => ({ code: c.code.code, display: c.code.display, provisional: c.verificationStatus === "provisional" }))
        : [],
      news,
      trend,
      medicines: rx.map((m) => {
        const mine = recent.filter((d) => d.medicationRequestId === m.id);
        return {
          name: `${m.genericName} ${m.strength}`,
          instruction: `${m.dose} ${m.route} ${m.frequency}`,
          given24h: mine.filter((d) => d.adminStatus === "given").length,
          missed24h: mine.filter((d) => NOT_GIVEN.includes(d.adminStatus)).length,
          overdue: doses.filter((d) => d.medicationRequestId === m.id && isOverdue(d)).length,
        };
      }),
      missedDoses: see.rx && see.doses ? missed.map((d) => ({ drug: drugName(d.medicationRequestId), at: d.scheduledAt, status: d.adminStatus, note: d.note })) : [],
      results,
      pending,
      notes: see.notes
        ? allNotes
            .filter((n) => n.encounterId === encounter.id && n.writtenAt >= dayAgo)
            .sort((a, b) => b.writtenAt.localeCompare(a.writtenAt))
            .slice(0, 3)
            .map((n) => ({ at: n.writtenAt, author: nameOf(n.authorId), shift: n.shift, text: n.text }))
        : [],
      lastReview: lastReview && reviewView(lastReview),
      todayReview: todayReview && reviewView(todayReview),
      openJobs,
      flags,
    };
  });

  const team = activeOnly(listRecords("practitioners"))
    .filter((p) => p.employmentStatus === "active" && p.facilityIds.includes(ward.facilityId) && ["doctor", "specialist", "nurse", "pharmacist"].includes(p.role))
    .map((p) => ({ id: p.id, name: staffName(p), roleLabel: ROLE_LABELS[p.role] }))
    .sort((a, b) => a.roleLabel.localeCompare(b.roleLabel) || a.name.localeCompare(b.name));

  return {
    ward,
    facilityName: findRecord("facilities", ward.facilityId)?.name ?? "",
    departmentName: department?.name ?? "",
    headName: department?.headId ? nameOf(department.headId) : undefined,
    roundDate: today,
    patients,
    totals: {
      patients: patients.length,
      seen: patients.filter((p) => p.todayReview).length,
      highRisk: patients.filter((p) => p.news.score >= 5).length,
      openJobs: patients.reduce((t, p) => t + p.openJobs.length, 0),
      goingHome: patients.filter((p) => (p.todayReview ?? p.lastReview)?.decision === "discharge-today").length,
    },
    team,
    can: { review: can(user, "clinical-notes", "update"), tickJobs: can(user, "inpatient", "update") },
  };
}
