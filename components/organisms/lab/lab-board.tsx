"use client";

import { useState } from "react";
import { Beaker, CheckCheck, FlaskConical, ShieldAlert, Syringe } from "lucide-react";
import { collectSample, getFacility, getLabWorklist, signOffBlockReason, type LabStep, type LabWorkItem } from "@/lib/data";
import { useData, useSession } from "@/lib/hooks/use-data";
import { can } from "@/lib/permissions";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { hasCritical, LabWorkRow } from "@/components/molecules/lab-work-row";
import { PageHeader } from "@/components/molecules/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LabCataloguePanel } from "./lab-catalogue-panel";
import { RejectDialog } from "./reject-dialog";
import { ResultDialog } from "./result-dialog";
import { SignOffDialog } from "./signoff-dialog";

const STEPS: { step: LabStep; label: string; empty: string; icon: typeof Beaker }[] = [
  { step: "collect", label: "To collect", empty: "No samples to collect", icon: Syringe },
  { step: "enter", label: "To test", empty: "No samples waiting for results", icon: Beaker },
  { step: "authorise", label: "To sign off", empty: "Nothing waiting for sign-off", icon: FlaskConical },
  { step: "done", label: "Signed off today", empty: "Nothing signed off yet today", icon: CheckCheck },
];

/**
 * The lab work list. Each test moves through four steps:
 * collect the sample → enter the result → sign it off → done.
 * Stat and urgent tests come first; anything past its turnaround time is marked.
 */
export function LabBoard() {
  const { user, session } = useSession();
  const scope = session?.activeFacility ?? "all";
  const { data: items, error } = useData(() => getLabWorklist({ scope }), [scope]);
  const [entering, setEntering] = useState<LabWorkItem | null>(null);
  const [rejecting, setRejecting] = useState<LabWorkItem | null>(null);
  const [signing, setSigning] = useState<LabWorkItem | null>(null);
  const [actionError, setActionError] = useState<Error | null>(null);
  if (!user) return null;

  const canCollect = can(user, "lab-orders", "update");
  const canEnter = can(user, "lab-results", "create");
  const canSign = can(user, "lab-results", "approve");
  // Same rule as the data layer: no licence, wrong regulator or expired licence blocks sign-off
  const signOffBlocked = canSign ? signOffBlockReason(user, "laboratory") : null;
  const where = scope !== "all" ? getFacility(scope).name : "all your facilities";

  const collect = (item: LabWorkItem) => {
    try {
      collectSample(item.request.id);
      setActionError(null);
    } catch (e) {
      setActionError(e as Error);
    }
  };

  function actionsFor(item: LabWorkItem) {
    switch (item.step) {
      case "collect":
        return canCollect && <Button size="sm" onClick={() => collect(item)}>Collect sample</Button>;
      case "enter":
        return (
          <>
            {canEnter && <Button size="sm" onClick={() => setEntering(item)}>Enter result</Button>}
            {canCollect && (
              <Button size="sm" variant="outline" onClick={() => setRejecting(item)}>
                Reject sample
              </Button>
            )}
          </>
        );
      case "authorise":
        return canSign && !signOffBlocked && <Button size="sm" onClick={() => setSigning(item)}>Review and sign off</Button>;
      default:
        return (
          <span className="text-xs text-muted-foreground">
            Signed off by {item.authorisedBy}
            {item.report?.criticalCall && ` · phoned ${item.report.criticalCall.calledTo}`}
          </span>
        );
    }
  }

  const criticalWaiting = items?.filter((i) => i.step === "authorise" && hasCritical(i)).length ?? 0;
  const overdue = items?.filter((i) => i.overdue).length ?? 0;

  return (
    <>
      <PageHeader
        title="Laboratory"
        description={`Tests ordered at ${where}. Stat and urgent tests come first.`}
        actions={
          items && (
            <div className="flex flex-wrap gap-2">
              {criticalWaiting > 0 && <StatusBadge tone="danger">{criticalWaiting} critical to sign off</StatusBadge>}
              {overdue > 0 && <StatusBadge tone="warn">{overdue} past turnaround time</StatusBadge>}
            </div>
          )
        }
      />

      {signOffBlocked && (
        <Alert className="mb-4 border-destructive/25 bg-destructive-tint text-destructive-foreground">
          <ShieldAlert aria-hidden />
          <AlertDescription className="text-destructive-foreground">
            {signOffBlocked} You can still follow the work list{canEnter ? ", collect samples and enter results" : ""}.
          </AlertDescription>
        </Alert>
      )}
      {actionError && (
        <div className="mb-4">
          <ErrorState error={actionError} />
        </div>
      )}

      {error ? (
        <ErrorState error={error} />
      ) : !items ? (
        <LabSkeleton />
      ) : (
        <Tabs defaultValue="collect" className="gap-4">
          <div className="scroll-quiet -m-1 overflow-x-auto overflow-y-hidden p-1">
            <TabsList className="h-11 rounded-xl bg-card p-1 shadow-soft ring-1 ring-border">
              {STEPS.map((s) => (
                <TabsTrigger key={s.step} value={s.step} className="h-9 gap-2 rounded-lg px-3.5 data-[state=active]:bg-accent data-[state=active]:text-accent-foreground data-[state=active]:shadow-none">
                  {s.label}
                  <span className="grid h-5 min-w-5 place-items-center rounded-full bg-muted px-1.5 text-xs font-semibold tabular-nums">{items.filter((i) => i.step === s.step).length}</span>
                </TabsTrigger>
              ))}
              <TabsTrigger value="catalogue" className="h-9 gap-2 rounded-lg px-3.5 data-[state=active]:bg-accent data-[state=active]:text-accent-foreground data-[state=active]:shadow-none">
                Test catalogue
              </TabsTrigger>
            </TabsList>
          </div>
          {STEPS.map((s) => {
            const rows = items.filter((i) => i.step === s.step);
            return (
              <TabsContent key={s.step} value={s.step}>
                <Card className="py-0 shadow-soft ring-border">
                  {rows.length === 0 ? (
                    <EmptyState icon={s.icon} title={s.empty} />
                  ) : (
                    <ul className="divide-y" aria-label={s.label}>
                      {rows.map((item) => (
                        <LabWorkRow key={item.request.id} item={item} actions={actionsFor(item)} />
                      ))}
                    </ul>
                  )}
                </Card>
              </TabsContent>
            );
          })}
          <TabsContent value="catalogue">
            <LabCataloguePanel />
          </TabsContent>
        </Tabs>
      )}

      <ResultDialog item={entering} onClose={() => setEntering(null)} />
      <RejectDialog item={rejecting} onClose={() => setRejecting(null)} />
      <SignOffDialog item={signing} onClose={() => setSigning(null)} />
    </>
  );
}

export function LabSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading lab work list">
      <Skeleton className="h-11 w-full max-w-xl rounded-xl" />
      {[0, 1, 2, 3].map((i) => (
        <Skeleton key={i} className="h-24 rounded-xl" />
      ))}
    </div>
  );
}
