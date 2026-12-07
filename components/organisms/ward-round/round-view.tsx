"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, ArrowRight, BedDouble, CheckCircle2, Home, ListChecks, TriangleAlert, Users } from "lucide-react";
import { getWardRound, type RoundPatient } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import { cn } from "@/lib/utils/cn";
import { formatDate } from "@/lib/utils/time";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { StatTile } from "@/components/molecules/stat-tile";
import { BOARD_TAB } from "@/components/molecules/tab-count";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RoundJobsBoard } from "./round-jobs-board";
import { RoundPatientView } from "./round-patient";
import { ReviewDialog } from "./review-dialog";

/** Today's round on one ward: bed by bed, or as one list of jobs for the team. */
export function RoundView({ wardId }: { wardId: string }) {
  const { data: view, error } = useData(() => getWardRound(wardId), [wardId]);
  const [selected, setSelected] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState<RoundPatient | null>(null);

  const back = (
    <Link href="/wards/round" className="mb-4 inline-flex items-center gap-1.5 rounded-md text-sm font-medium text-muted-foreground hover:text-foreground">
      <ArrowLeft aria-hidden className="size-4" /> Ward rounds
    </Link>
  );
  if (error) {
    return (
      <>
        {back}
        {error.name === "NotFoundError" ? (
          <Card className="shadow-soft ring-border">
            <EmptyState icon={BedDouble} title="Ward not found" />
          </Card>
        ) : (
          <ErrorState error={error} />
        )}
      </>
    );
  }
  if (!view) return <RoundSkeleton />;

  const patients = view.patients;
  // Start with the first patient not yet seen today
  const currentId = selected ?? patients.find((p) => !p.todayReview)?.encounterId ?? patients[0]?.encounterId;
  const index = patients.findIndex((p) => p.encounterId === currentId);
  const current = patients[index];
  const go = (i: number) => {
    setSelected(patients[i].encounterId);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const { totals } = view;

  return (
    <>
      {back}
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Ward round: {view.ward.name}</h1>
          <p className="text-sm text-muted-foreground">
            {formatDate(view.roundDate)} · {view.departmentName}
            {view.headName && ` (head: ${view.headName})`} · {view.facilityName}
          </p>
        </div>
        <div className="w-full max-w-xs" aria-label={`${totals.seen} of ${totals.patients} patients seen`}>
          <p className="mb-1 text-sm font-medium">
            Seen {totals.seen} of {totals.patients}
          </p>
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${totals.patients ? (totals.seen / totals.patients) * 100 : 0}%` }} />
          </div>
        </div>
      </div>

      <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile icon={Users} tone="brand" label="Patients" value={String(totals.patients)} />
        <StatTile icon={TriangleAlert} tone={totals.highRisk ? "danger" : "ok"} label="NEWS2 5 or more" value={String(totals.highRisk)} hint={totals.highRisk ? "See these first" : "None"} index={1} />
        <StatTile icon={ListChecks} tone={totals.openJobs ? "warn" : "ok"} label="Open jobs" value={String(totals.openJobs)} index={2} />
        <StatTile icon={Home} tone="info" label="Going home today" value={String(totals.goingHome)} index={3} />
      </div>

      {patients.length === 0 ? (
        <Card className="shadow-soft ring-border">
          <EmptyState icon={BedDouble} title="No patients on this ward">
            Admitted patients appear here for the round.
          </EmptyState>
        </Card>
      ) : (
        <Tabs defaultValue="beds" className="gap-4">
          <TabsList className="h-11 rounded-xl bg-card p-1 shadow-soft ring-1 ring-border">
            <TabsTrigger value="beds" className={BOARD_TAB}>
              Bed by bed
            </TabsTrigger>
            <TabsTrigger value="jobs" className={BOARD_TAB}>
              Jobs list ({totals.openJobs})
            </TabsTrigger>
          </TabsList>
          <TabsContent value="beds">
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-[16rem_1fr]">
              <nav aria-label="Patients on this ward" className="min-w-0 lg:sticky lg:top-4 lg:self-start">
                <ul className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
                  {patients.map((p, i) => {
                    const news = p.news.measured ? p.news.score : undefined;
                    const active = i === index;
                    return (
                      <li key={p.encounterId} className="shrink-0 lg:shrink">
                        <button
                          type="button"
                          onClick={() => go(i)}
                          aria-current={active ? "true" : undefined}
                          className={cn("relative flex w-56 items-center gap-3 rounded-xl border bg-card px-3 py-2.5 text-left transition-colors hover:border-primary/40 lg:w-full", active && "border-primary ring-2 ring-primary/20")}
                        >
                          <span className="w-12 shrink-0 font-mono text-xs text-muted-foreground">{p.bedLabel}</span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium">{p.patient.name}</span>
                            <span className="block text-xs text-muted-foreground">Day {p.day}</span>
                          </span>
                          {news !== undefined && (
                            <span
                              className={cn("rounded-md px-1.5 py-0.5 text-xs font-semibold tabular-nums", news >= 5 ? "bg-destructive-tint text-destructive-foreground" : p.news.risk === "low-medium" ? "bg-warning-tint text-warning-foreground" : "bg-muted text-muted-foreground")}
                              title="NEWS2"
                            >
                              <span className="sr-only">NEWS2 </span>
                              {news}
                            </span>
                          )}
                          {p.todayReview && <CheckCircle2 aria-label="Seen today" className="size-4 shrink-0 text-success" />}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </nav>
              {current && (
                <div className="min-w-0">
                  <RoundPatientView p={current} canReview={view.can.review} canTick={view.can.tickJobs} onReview={() => setReviewing(current)} />
                  <div className="mt-5 flex justify-between gap-3">
                    <Button variant="outline" disabled={index === 0} onClick={() => go(index - 1)}>
                      <ArrowLeft aria-hidden /> Previous patient
                    </Button>
                    <Button variant="outline" disabled={index === patients.length - 1} onClick={() => go(index + 1)}>
                      Next patient <ArrowRight aria-hidden />
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </TabsContent>
          <TabsContent value="jobs">
            <RoundJobsBoard view={view} />
          </TabsContent>
        </Tabs>
      )}

      <ReviewDialog
        patient={reviewing}
        view={view}
        hasNext={index < patients.length - 1}
        onClose={() => setReviewing(null)}
        onSaved={(goNext) => {
          setReviewing(null);
          if (goNext && index < patients.length - 1) go(index + 1);
        }}
      />
    </>
  );
}

export function RoundSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading the ward round">
      <Skeleton className="h-6 w-32" />
      <Skeleton className="h-10 w-80" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[104px] rounded-xl" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[16rem_1fr]">
        <Skeleton className="h-96 rounded-xl" />
        <Skeleton className="h-96 rounded-xl" />
      </div>
    </div>
  );
}

