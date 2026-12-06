"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, Banknote, FileX2, Gavel, Send, Stethoscope, TriangleAlert } from "lucide-react";
import { getClaimView } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import { formatNaira } from "@/lib/utils/money";
import { formatDate, formatDateTime } from "@/lib/utils/time";
import { CodeChip } from "@/components/atoms/code-chip";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { PanelCard } from "@/components/molecules/panel-card";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { CLAIM_STATUS } from "../patients/chart/status-labels";
import { ClaimDiagnosisDialog } from "./claim-diagnosis-dialog";
import { ClaimItemsTable } from "./claim-items-table";
import { ClaimPaidDialog } from "./claim-paid-dialog";
import { ClaimTimeline } from "./claim-timeline";
import { ReviewClaimDialog } from "./review-claim-dialog";
import { SubmitClaimDialog } from "./submit-claim-dialog";

/** One claim: what is claimed, for which diagnoses, and its story from draft to paid. */
export function ClaimView({ claimId }: { claimId: string }) {
  const { data: view, error } = useData(() => getClaimView(claimId), [claimId]);
  const [dialog, setDialog] = useState<"dx" | "submit" | "review" | "paid" | null>(null);

  const back = (
    <Link href="/insurance" className="mb-4 inline-flex items-center gap-1.5 rounded-md text-sm font-medium text-muted-foreground hover:text-foreground">
      <ArrowLeft aria-hidden className="size-4" /> Insurance and claims
    </Link>
  );
  if (error) {
    return (
      <>
        {back}
        {error.name === "NotFoundError" ? (
          <Card className="shadow-soft ring-border">
            <EmptyState icon={FileX2} title="Claim not found" />
          </Card>
        ) : (
          <ErrorState error={error} />
        )}
      </>
    );
  }
  if (!view) return <ClaimSkeleton />;
  const { claim, can } = view;
  const status = CLAIM_STATUS[claim.claimStatus];
  const anyAction = can.editDiagnosis || can.submit || can.review || can.markPaid;

  return (
    <>
      {back}
      <Card className="shadow-soft mb-5 gap-3 p-5 ring-border">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2">
              <CodeChip>{claim.claimNumber}</CodeChip>
              <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
              {claim.preAuthCode && (
                <span className="text-sm text-muted-foreground">
                  PA code <CodeChip>{claim.preAuthCode}</CodeChip>
                </span>
              )}
            </p>
            <Link href={`/patients/${view.patient.id}`} className="mt-2 block text-xl font-semibold tracking-tight hover:text-primary">
              {view.patient.name}
            </Link>
            <p className="text-sm text-muted-foreground">
              {view.payerName} · {view.planName} · enrollee <span className="font-mono">{view.enrolleeId}</span>
            </p>
            <p className="text-sm text-muted-foreground">
              {view.facilityName}
              {view.visitReason && <> · {view.visitReason}</>}
              {view.invoiceNumber && (
                <>
                  {" · bill "}
                  {can.openBill ? (
                    <Link href={`/billing/${claim.invoiceId}`} className="font-medium text-primary hover:underline">
                      {view.invoiceNumber}
                    </Link>
                  ) : (
                    view.invoiceNumber
                  )}
                </>
              )}
            </p>
          </div>
          <dl className="flex gap-6 text-right">
            <div>
              <dt className="text-xs text-muted-foreground">Claimed</dt>
              <dd className="text-2xl font-bold tracking-tight tabular-nums">{formatNaira(claim.totalKobo)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Approved</dt>
              <dd className="text-2xl font-bold tracking-tight tabular-nums">{view.approvedKobo > 0 ? formatNaira(view.approvedKobo) : "–"}</dd>
            </div>
          </dl>
        </div>

        {view.warnings.length > 0 && (
          <ul className="space-y-1 rounded-lg border border-warning/30 bg-warning-tint px-3 py-2 text-sm text-warning-foreground">
            {view.warnings.map((w) => (
              <li key={w} className="flex gap-2">
                <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" /> {w}
              </li>
            ))}
          </ul>
        )}

        {anyAction && (
          <div className="flex flex-wrap gap-2 border-t pt-3">
            {can.submit && (
              <Button onClick={() => setDialog("submit")}>
                <Send aria-hidden /> {claim.claimStatus === "queried" ? "Answer and resubmit" : "Submit to HMO"}
              </Button>
            )}
            {can.editDiagnosis && (
              <Button variant="outline" onClick={() => setDialog("dx")}>
                <Stethoscope aria-hidden /> Edit diagnoses
              </Button>
            )}
            {can.review && (
              <Button onClick={() => setDialog("review")}>
                <Gavel aria-hidden /> Review claim
              </Button>
            )}
            {can.markPaid && (
              <Button onClick={() => setDialog("paid")}>
                <Banknote aria-hidden /> Record HMO payment
              </Button>
            )}
          </div>
        )}
      </Card>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <PanelCard title="What is claimed" description={`${claim.items.length} line${claim.items.length === 1 ? "" : "s"}, after the patient's co-pay`}>
            <ClaimItemsTable claim={claim} />
          </PanelCard>
          <PanelCard title="Diagnoses" description="ICD-10">
            {claim.diagnosis.length === 0 ? (
              <p className="px-5 pb-4 text-sm text-muted-foreground">None yet.</p>
            ) : (
              <ul className="divide-y border-t text-sm">
                {claim.diagnosis.map((d) => (
                  <li key={d.code} className="flex items-center gap-2 px-5 py-2">
                    <CodeChip>{d.code}</CodeChip> {d.display}
                  </li>
                ))}
              </ul>
            )}
          </PanelCard>
        </div>
        <PanelCard title="History" description={claim.submittedAt ? `Last sent ${formatDate(claim.submittedAt)}` : `Drafted ${formatDateTime(claim.createdAt)}`}>
          <ClaimTimeline view={view} />
        </PanelCard>
      </div>

      <ClaimDiagnosisDialog claim={claim} open={dialog === "dx"} onClose={() => setDialog(null)} />
      <SubmitClaimDialog view={view} open={dialog === "submit"} onClose={() => setDialog(null)} />
      <ReviewClaimDialog view={view} open={dialog === "review"} onClose={() => setDialog(null)} />
      <ClaimPaidDialog view={view} open={dialog === "paid"} onClose={() => setDialog(null)} />
    </>
  );
}

export function ClaimSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading claim">
      <Skeleton className="h-5 w-40" />
      <Skeleton className="h-40 rounded-2xl" />
      <div className="grid gap-5 lg:grid-cols-3">
        <Skeleton className="h-72 rounded-2xl lg:col-span-2" />
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    </div>
  );
}
