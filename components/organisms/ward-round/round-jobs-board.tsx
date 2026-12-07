"use client";

import { ListChecks } from "lucide-react";
import type { WardRoundView } from "@/lib/data";
import { ROUND_JOB_OWNERS } from "@/lib/data";
import { EmptyState } from "@/components/molecules/empty-state";
import { PanelCard } from "@/components/molecules/panel-card";
import { Card } from "@/components/ui/card";
import { JobList } from "./job-list";
import { OWNER_LABEL } from "./round-labels";

/** Every open job on the ward, grouped by who does it, so each person has one list. */
export function RoundJobsBoard({ view }: { view: WardRoundView }) {
  const all = view.patients.flatMap((p) => p.openJobs.map((j) => ({ ...j, bed: p.bedLabel, name: p.patient.name })));
  if (all.length === 0) {
    return (
      <Card className="shadow-soft ring-border">
        <EmptyState icon={ListChecks} title="No open jobs">
          Jobs agreed on the round appear here until they are ticked off.
        </EmptyState>
      </Card>
    );
  }
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {ROUND_JOB_OWNERS.map((owner) => {
        const mine = all.filter((j) => j.job.owner === owner).sort((a, b) => Number(b.job.urgent) - Number(a.job.urgent));
        if (mine.length === 0) return null;
        return (
          <PanelCard key={owner} title={OWNER_LABEL[owner]} description={`${mine.length} open, ${mine.filter((j) => j.job.urgent).length} urgent`}>
            <ul className="space-y-3 px-5 pb-5">
              {mine.map((j) => (
                <li key={j.job.id}>
                  <p className="mb-1 text-xs text-muted-foreground">
                    Bed {j.bed} · {j.name}
                  </p>
                  <JobList reviewId={j.reviewId} jobs={[j.job]} canTick={view.can.tickJobs} idPrefix={`board-${owner}`} hideOwner />
                </li>
              ))}
            </ul>
          </PanelCard>
        );
      })}
    </div>
  );
}
