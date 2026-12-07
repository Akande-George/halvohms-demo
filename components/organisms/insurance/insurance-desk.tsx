"use client";

import { BadgeCheck, CircleHelp, Clock, Landmark } from "lucide-react";
import { getFacility, getInsuranceDesk } from "@/lib/data";
import { useData, useSession } from "@/lib/hooks/use-data";
import { formatNairaWhole } from "@/lib/utils/money";
import { ErrorState } from "@/components/molecules/error-state";
import { PageHeader } from "@/components/molecules/page-header";
import { StatTile } from "@/components/molecules/stat-tile";
import { BOARD_TAB, TabCount } from "@/components/molecules/tab-count";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ClaimsPanel } from "./claims-panel";
import { EligibilityPanel } from "./eligibility-panel";
import { PreAuthPanel } from "./preauth-panel";
import { ReadyPanel } from "./ready-panel";
import { ReconciliationPanel } from "./reconciliation-panel";

/**
 * The Insurance page. Hospital staff prepare claims and request
 * pre-authorisations; HMO reps review them. Each tab only shows if the
 * role may use it.
 */
export function InsuranceDesk({ initialTab }: { initialTab?: string }) {
  const { session } = useSession();
  const scope = session?.activeFacility ?? "all";
  const { data, error } = useData(() => getInsuranceDesk(scope), [scope]);

  if (error) return <ErrorState error={error} />;
  if (!data) {
    return (
      <>
        <PageHeader title="Insurance and claims" description="HMO and NHIA cover, pre-authorisations and claims." />
        <InsuranceSkeleton />
      </>
    );
  }

  const isPayer = !!data.payerName;
  const where = scope !== "all" ? getFacility(scope).name : "all your facilities";
  const tabs = [
    data.can.claims && "claims",
    data.can.createClaim && "ready",
    data.can.preauth && "preauth",
    !isPayer && "eligibility",
    data.can.claims && "reconciliation",
  ].filter(Boolean) as string[];
  const start = initialTab && tabs.includes(initialTab) ? initialTab : tabs[0];
  const { totals } = data;

  return (
    <>
      <PageHeader
        title={isPayer ? `${data.payerName} review desk` : "Insurance and claims"}
        description={isPayer ? `Claims and pre-authorisations for ${data.payerName} enrollees at every facility. You only see your own enrollees.` : `HMO and NHIA cover, pre-authorisations and claims at ${where}.`}
      />
      <div className="space-y-5">
        {data.can.claims && (
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatTile icon={Clock} tone="info" label={isPayer ? "Claims to review" : "Waiting for HMOs"} value={formatNairaWhole(totals.awaitingReviewKobo)} hint={`${totals.awaitingReviewCount} claim${totals.awaitingReviewCount === 1 ? "" : "s"}`} />
            <StatTile icon={CircleHelp} tone="warn" label={isPayer ? "Queried, with the hospital" : "Queries to answer"} value={String(totals.queriedCount)} index={1} />
            <StatTile icon={BadgeCheck} tone="brand" label="Approved, not yet paid" value={formatNairaWhole(totals.approvedUnpaidKobo)} index={2} />
            <StatTile icon={Landmark} tone="ok" label="Paid in the last 30 days" value={formatNairaWhole(totals.paidLast30Kobo)} index={3} />
          </div>
        )}

        <Tabs defaultValue={start} className="gap-4">
          <div className="scroll-quiet -m-1 overflow-x-auto overflow-y-hidden p-1">
            <TabsList className="h-11 rounded-xl bg-card p-1 shadow-soft ring-1 ring-border">
              {tabs.includes("claims") && (
                <TabsTrigger value="claims" className={BOARD_TAB}>
                  Claims <TabCount n={data.claims.length} />
                </TabsTrigger>
              )}
              {tabs.includes("ready") && (
                <TabsTrigger value="ready" className={BOARD_TAB}>
                  Ready to claim <TabCount n={data.ready.filter((r) => !r.blocker).length} />
                </TabsTrigger>
              )}
              {tabs.includes("preauth") && (
                <TabsTrigger value="preauth" className={BOARD_TAB}>
                  Pre-authorisations {totals.preauthWaiting > 0 && <TabCount n={totals.preauthWaiting} />}
                </TabsTrigger>
              )}
              {tabs.includes("eligibility") && (
                <TabsTrigger value="eligibility" className={BOARD_TAB}>
                  Eligibility check
                </TabsTrigger>
              )}
              {tabs.includes("reconciliation") && (
                <TabsTrigger value="reconciliation" className={BOARD_TAB}>
                  Reconciliation
                </TabsTrigger>
              )}
            </TabsList>
          </div>

          {tabs.includes("claims") && (
            <TabsContent value="claims">
              <ClaimsPanel rows={data.claims} isPayer={isPayer} />
            </TabsContent>
          )}
          {tabs.includes("ready") && (
            <TabsContent value="ready">
              <ReadyPanel rows={data.ready} />
            </TabsContent>
          )}
          {tabs.includes("preauth") && (
            <TabsContent value="preauth">
              <PreAuthPanel rows={data.preauths} isPayer={isPayer} canRequest={data.can.requestPreauth} canDecide={data.can.decidePreauth} scope={scope} />
            </TabsContent>
          )}
          {tabs.includes("eligibility") && (
            <TabsContent value="eligibility">
              <EligibilityPanel />
            </TabsContent>
          )}
          {tabs.includes("reconciliation") && (
            <TabsContent value="reconciliation">
              <ReconciliationPanel rows={data.reconciliation} isPayer={isPayer} />
            </TabsContent>
          )}
        </Tabs>
      </div>
    </>
  );
}

export function InsuranceSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading insurance">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[104px] rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-11 w-[32rem] max-w-full rounded-xl" />
      <Skeleton className="h-80 rounded-2xl" />
    </div>
  );
}
