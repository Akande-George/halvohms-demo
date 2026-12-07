"use client";

import { useState } from "react";
import { setRoundJobDone } from "@/lib/data";
import type { RoundJob } from "@/lib/types";
import { cn } from "@/lib/utils/cn";
import { StatusBadge } from "@/components/atoms/status-badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { OWNER_LABEL } from "./round-labels";

/** Jobs from a ward round, ticked off by whoever does them. */
export function JobList({ reviewId, jobs, canTick, idPrefix, hideOwner }: { reviewId: string; jobs: RoundJob[]; canTick: boolean; idPrefix: string; hideOwner?: boolean }) {
  const [error, setError] = useState("");
  if (jobs.length === 0) return <p className="text-sm text-muted-foreground">No jobs.</p>;
  return (
    <>
      <ul className="space-y-1.5">
        {jobs.map((job) => {
          const id = `${idPrefix}-${job.id}`;
          return (
            <li key={job.id} className="flex items-start gap-2.5">
              <Checkbox
                id={id}
                checked={job.done}
                disabled={!canTick}
                className="mt-0.5"
                onCheckedChange={(v) => {
                  setError("");
                  try {
                    setRoundJobDone(reviewId, job.id, v === true);
                  } catch (e) {
                    setError((e as Error).message);
                  }
                }}
              />
              <Label htmlFor={id} className={cn("flex flex-wrap items-center gap-1.5 text-sm leading-snug font-normal", job.done && "text-muted-foreground line-through")}>
                {job.text}
                {!hideOwner && <span className="text-xs text-muted-foreground no-underline">· {OWNER_LABEL[job.owner]}</span>}
                {job.urgent && !job.done && <StatusBadge tone="danger">Urgent</StatusBadge>}
              </Label>
            </li>
          );
        })}
      </ul>
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive-foreground">
          {error}
        </p>
      )}
    </>
  );
}
