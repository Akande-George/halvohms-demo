/**
 * Ward round actions: save a patient's review (FHIR ClinicalImpression) and
 * tick off jobs agreed on the round. Nothing is deleted; every change is
 * written to the audit log.
 */
import type { ID, RoundJob, WardRoundReview } from "@/lib/types";
import { VITAL_SIGNS } from "@/lib/codes/loinc";
import { newId } from "@/lib/utils/ids";
import { news2 } from "@/lib/utils/news2";
import { addDays, lagosDate, nowIso } from "@/lib/utils/time";
import { assertCan, assertFacilityAccess } from "./access";
import { logAudit } from "./audit";
import { NotFoundError, RuleError } from "./errors";
import { activeOnly, findRecord, insertRecord, listRecords, updateRecord } from "./records";
import { wardRoundReviewSchema, type WardRoundReviewInput } from "./ward-round-schemas";

const DECISION_TEXT: Record<WardRoundReview["decision"], string> = {
  continue: "continue current plan",
  "step-up": "step up care",
  "discharge-soon": "discharge planned",
  "discharge-today": "discharge today",
};

/** The latest reading of each NEWS2 sign, to store the score with the review. */
function currentNews2(encounterId: ID): number | undefined {
  const vitals = activeOnly(listRecords("observations")).filter((o) => o.encounterId === encounterId && o.category === "vital-signs" && o.valueQuantity);
  const latest = (code: string) => vitals.filter((o) => o.code.code === code).sort((a, b) => a.effectiveAt.localeCompare(b.effectiveAt)).at(-1)?.valueQuantity?.value;
  const result = news2({
    respiratoryRate: latest(VITAL_SIGNS.respiratoryRate.code),
    spo2: latest(VITAL_SIGNS.spo2.code),
    systolic: latest(VITAL_SIGNS.systolic.code),
    heartRate: latest(VITAL_SIGNS.heartRate.code),
    temperature: latest(VITAL_SIGNS.temperature.code),
  });
  return result.measured ? result.score : undefined;
}

/** A doctor records the round review for one admitted patient. */
export function saveRoundReview(encounterId: ID, input: WardRoundReviewInput): WardRoundReview {
  const user = assertCan("clinical-notes", "update");
  const data = wardRoundReviewSchema.parse(input);
  const encounter = findRecord("encounters", encounterId);
  if (!encounter || encounter.recordStatus !== "active" || !encounter.hospitalisation) throw new NotFoundError("Admission", encounterId);
  assertFacilityAccess(user, encounter.facilityId, "That admission");
  const stay = encounter.hospitalisation;
  if (stay.dischargedAt) throw new RuleError("This patient has been discharged. Ward round reviews are for patients still on the ward.");

  const today = lagosDate();
  if (data.expectedDischarge && (data.expectedDischarge < today || data.expectedDischarge > addDays(today, 60))) throw new RuleError("The expected discharge date must be between today and 60 days from now.");
  // People listed as present must work at this facility
  const team = [...new Set(data.teamIds)].filter((id) => id !== user.id);
  for (const id of team) {
    const p = findRecord("practitioners", id);
    if (!p || !p.facilityIds.includes(encounter.facilityId)) throw new RuleError("Everyone on the round must work at this facility.");
  }

  const jobs: RoundJob[] = data.jobs.map((j) => ({ id: newId("job"), text: j.text, owner: j.owner, urgent: j.urgent, done: false }));
  const review = insertRecord(
    "wardRounds",
    {
      resourceType: "ClinicalImpression",
      facilityId: encounter.facilityId,
      patientId: encounter.patientId,
      encounterId,
      wardId: stay.wardId,
      roundDate: today,
      reviewedAt: nowIso(),
      leadId: user.id,
      teamIds: team,
      progress: data.progress,
      examination: data.examination,
      impression: data.impression,
      plan: data.plan,
      checklist: data.checklist,
      escalation: data.escalation,
      decision: data.decision,
      expectedDischarge: data.decision === "discharge-today" ? today : data.expectedDischarge,
      news2: currentNews2(encounterId),
      jobs,
    },
    user.id,
    "wrr",
  );
  logAudit({
    action: "create",
    resourceType: "ClinicalImpression",
    resourceId: review.id,
    patientId: encounter.patientId,
    facilityId: encounter.facilityId,
    summary: `Ward round review: ${DECISION_TEXT[data.decision]}${jobs.length ? `, ${jobs.length} job${jobs.length === 1 ? "" : "s"}` : ""}`,
  });
  return review;
}

/** Tick a round job done (or undo a tick made by mistake). */
export function setRoundJobDone(reviewId: ID, jobId: ID, done: boolean): WardRoundReview {
  const user = assertCan("inpatient", "update");
  const review = findRecord("wardRounds", reviewId);
  if (!review || review.recordStatus !== "active") throw new NotFoundError("Ward round review", reviewId);
  assertFacilityAccess(user, review.facilityId, "That review");
  const encounter = findRecord("encounters", review.encounterId);
  if (encounter?.hospitalisation?.dischargedAt) throw new RuleError("This patient has gone home, so the jobs are closed.");
  const job = review.jobs.find((j) => j.id === jobId);
  if (!job) throw new NotFoundError("Job", jobId);
  if (job.done === done) throw new RuleError(done ? "This job is already done." : "This job is not done yet.");
  // Only the person who ticked it can undo the tick
  if (!done && job.doneBy !== user.id) throw new RuleError("Only the person who ticked this job can undo it.");
  const jobs = review.jobs.map((j) => (j.id === jobId ? { ...j, done, doneBy: done ? user.id : undefined, doneAt: done ? nowIso() : undefined } : j));
  const updated = updateRecord("wardRounds", reviewId, { jobs }, user.id);
  logAudit({ action: "update", resourceType: "ClinicalImpression", resourceId: reviewId, patientId: review.patientId, facilityId: review.facilityId, summary: `Round job ${done ? "done" : "reopened"}: ${job.text}` });
  return updated;
}
