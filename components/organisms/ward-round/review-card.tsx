import { CHECKLIST_ITEMS, type ReviewView } from "@/lib/data";
import { formatDate, formatTime } from "@/lib/utils/time";
import { StatusBadge } from "@/components/atoms/status-badge";
import { RichText } from "@/components/ui/rich-text";
import { JobList } from "./job-list";
import { DECISION_LABEL, ESCALATION_LABEL } from "./round-labels";

/** One ward round review: who saw the patient, the SOAP note, the decision and the jobs. */
export function ReviewCard({ review, title, canTick }: { review: ReviewView; title: string; canTick: boolean }) {
  const needs = CHECKLIST_ITEMS.filter(([key]) => !review.checklist[key]);
  return (
    <section className="space-y-3 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">{title}</h3>
          <p className="text-xs text-muted-foreground">
            {formatDate(review.reviewedAt)} at {formatTime(review.reviewedAt)} · {review.leadName}
            {review.teamNames.length > 0 && ` with ${review.teamNames.join(", ")}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <StatusBadge tone={review.decision === "step-up" ? "danger" : review.decision.startsWith("discharge") ? "ok" : "brand"}>{DECISION_LABEL[review.decision]}</StatusBadge>
          {review.escalation !== "full" && <StatusBadge tone="warn">{ESCALATION_LABEL[review.escalation]}</StatusBadge>}
        </div>
      </div>
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        {review.progress && (
          <div>
            <dt className="text-xs font-medium text-muted-foreground">Progress (S)</dt>
            <dd>
              <RichText value={review.progress} />
            </dd>
          </div>
        )}
        {review.examination && (
          <div>
            <dt className="text-xs font-medium text-muted-foreground">Examination (O)</dt>
            <dd>
              <RichText value={review.examination} />
            </dd>
          </div>
        )}
        <div>
          <dt className="text-xs font-medium text-muted-foreground">Impression (A)</dt>
          <dd>
            <RichText value={review.impression} className="font-medium" />
          </dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-muted-foreground">Plan (P)</dt>
          <dd>
            <RichText value={review.plan} />
          </dd>
        </div>
        {review.expectedDischarge && (
          <div>
            <dt className="text-xs font-medium text-muted-foreground">Expected discharge</dt>
            <dd>{formatDate(review.expectedDischarge)}</dd>
          </div>
        )}
        {review.news2 !== undefined && (
          <div>
            <dt className="text-xs font-medium text-muted-foreground">NEWS2 at review</dt>
            <dd className="tabular-nums">{review.news2}</dd>
          </div>
        )}
      </dl>
      {needs.length > 0 && (
        <p className="rounded-lg bg-warning-tint px-3 py-2 text-sm text-warning-foreground">
          <span className="font-medium">Checklist items needing action:</span> {needs.map(([, label]) => label).join("; ")}.
        </p>
      )}
      <div>
        <h4 className="mb-1.5 text-xs font-medium text-muted-foreground">Jobs</h4>
        <JobList reviewId={review.id} jobs={review.jobs} canTick={canTick} idPrefix={`rv-${review.id}`} />
      </div>
    </section>
  );
}
