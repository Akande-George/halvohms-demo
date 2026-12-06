"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Route } from "lucide-react";
import { actAsForJourney, getJourney, type JourneyStep } from "@/lib/data";
import { useData, useSession } from "@/lib/hooks/use-data";
import { cn } from "@/lib/utils/cn";
import { CodeChip } from "@/components/atoms/code-chip";
import { StatusBadge } from "@/components/atoms/status-badge";
import { ErrorState } from "@/components/molecules/error-state";
import { PageHeader } from "@/components/molecules/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * One patient walked through every module. Each step says what happens, shows
 * where the patient is now, and lets you jump in as the right member of staff.
 */
export function JourneyView() {
  const router = useRouter();
  const { user } = useSession();
  const { data: journey, error } = useData(() => getJourney(), []);

  if (error) return <ErrorState error={error} />;
  const header = <PageHeader eyebrow="Guided journey" title="Follow one patient through the hospital" description="Do each step in its own module, as the person who would really do it. This page updates as you go." />;
  if (!journey) {
    return (
      <>
        {header}
        <div className="space-y-3" aria-busy="true" aria-label="Loading the journey">
          <Skeleton className="h-24 rounded-2xl" />
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-32 rounded-2xl" />
          ))}
        </div>
      </>
    );
  }

  const done = journey.steps.filter((s) => s.status === "done").length;
  const goAs = (step: JourneyStep) => {
    if (step.actorId) actAsForJourney(step.actorId);
    router.push(step.href);
  };

  return (
    <>
      {header}
      <Card className="mb-6 flex-row flex-wrap items-center justify-between gap-4 p-5 shadow-soft ring-border">
        <div>
          <p className="text-xs font-medium text-muted-foreground">The patient</p>
          <p className="text-lg font-semibold">{journey.patientName}</p>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <CodeChip>{journey.mpiId}</CodeChip>
            {journey.mrn && <CodeChip>{journey.mrn}</CodeChip>}
            {journey.payerName && <span>{journey.payerName}</span>}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">Here today for a hypertension and diabetes review in Ilorin.</p>
        </div>
        <div className="min-w-48">
          <p className="mb-1.5 text-sm font-medium tabular-nums">
            {done} of {journey.steps.length} steps done
          </p>
          <div className="h-2 rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={journey.steps.length} aria-valuenow={done} aria-label="Journey progress">
            <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${(done / journey.steps.length) * 100}%` }} />
          </div>
        </div>
      </Card>

      <ol className="space-y-4">
        {journey.steps.map((step, i) => {
          const isYou = user?.id === step.actorId;
          return (
            <li key={step.key} className="relative flex gap-4">
              <div className="flex flex-col items-center">
                <span
                  aria-hidden
                  className={cn(
                    "grid size-9 shrink-0 place-items-center rounded-full text-sm font-semibold",
                    step.status === "done" && "bg-success text-white",
                    step.status === "now" && "bg-primary text-primary-foreground ring-4 ring-primary/20",
                    step.status === "waiting" && "bg-muted text-muted-foreground",
                  )}
                >
                  {step.status === "done" ? <Check className="size-4" /> : i + 1}
                </span>
                {i < journey.steps.length - 1 && <span aria-hidden className="mt-1 w-px flex-1 bg-border" />}
              </div>
              <Card className={cn("mb-1 flex-1 gap-3 p-5 shadow-soft ring-border", step.status === "now" && "ring-2 ring-primary/40")}>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold">
                    <span className="sr-only">Step {i + 1}: </span>
                    {step.title}
                  </h2>
                  <StatusBadge tone={step.status === "done" ? "ok" : step.status === "now" ? "brand" : "neutral"}>{step.status === "done" ? "Done" : step.status === "now" ? "Do this next" : "Later"}</StatusBadge>
                  <span className="text-xs text-muted-foreground">{step.roleLabel}</span>
                </div>
                <p className="text-sm text-muted-foreground">{step.what}</p>
                <p className="text-sm font-medium">{step.detail}</p>
                <div className="flex flex-wrap gap-2">
                  {step.actorId && !isYou ? (
                    <Button size="sm" variant={step.status === "now" ? "default" : "outline"} onClick={() => goAs(step)}>
                      Go as {step.actorName} <ArrowRight aria-hidden />
                    </Button>
                  ) : (
                    <Button size="sm" variant={step.status === "now" ? "default" : "outline"} asChild>
                      <Link href={step.href}>
                        Open {step.title.toLowerCase()} <ArrowRight aria-hidden />
                      </Link>
                    </Button>
                  )}
                </div>
              </Card>
            </li>
          );
        })}
      </ol>
      <p className="mt-6 flex items-center gap-2 text-sm text-muted-foreground">
        <Route aria-hidden className="size-4" /> To start again, use &ldquo;Reset demo data&rdquo; in the banner at the top.
      </p>
    </>
  );
}
