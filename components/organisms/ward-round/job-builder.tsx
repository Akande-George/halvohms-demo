"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { ROUND_JOB_OWNERS, roundJobSchema, type RoundJobInput } from "@/lib/data";
import type { RoundJobOwner } from "@/lib/types";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { StatusBadge } from "@/components/atoms/status-badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { OWNER_LABEL } from "./round-labels";

/** Build the list of jobs agreed for this patient: what, who, and whether it is urgent. */
export function JobBuilder({ jobs, onChange }: { jobs: RoundJobInput[]; onChange: (jobs: RoundJobInput[]) => void }) {
  const [text, setText] = useState("");
  const [owner, setOwner] = useState<RoundJobOwner>("nurse");
  const [urgent, setUrgent] = useState(false);
  const [error, setError] = useState("");

  function add() {
    const parsed = roundJobSchema.safeParse({ text, owner, urgent });
    if (!parsed.success) return setError(parsed.error.issues[0].message);
    onChange([...jobs, parsed.data]);
    setText("");
    setUrgent(false);
    setError("");
  }

  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">Jobs from this review</legend>
      {jobs.length > 0 && (
        <ul className="space-y-1.5">
          {jobs.map((job, i) => (
            <li key={i} className="flex items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-sm">
              <span className="flex flex-wrap items-center gap-1.5">
                {job.text} <span className="text-xs text-muted-foreground">· {OWNER_LABEL[job.owner]}</span>
                {job.urgent && <StatusBadge tone="danger">Urgent</StatusBadge>}
              </span>
              <Button type="button" variant="ghost" size="icon" className="size-8" aria-label={`Remove job: ${job.text}`} onClick={() => onChange(jobs.filter((_, j) => j !== i))}>
                <X aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="grid gap-2 sm:grid-cols-[1fr_10rem_auto_auto] sm:items-center">
        <Label htmlFor="wr-job-text" className="sr-only">
          New job
        </Label>
        <Input
          id="wr-job-text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            // Enter adds the job instead of saving the whole review
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          placeholder="For example: Repeat blood count tomorrow"
          aria-invalid={!!error || undefined}
        />
        <div>
          <Label htmlFor="wr-job-owner" className="sr-only">
            Who does it
          </Label>
          <ChoiceSelect id="wr-job-owner" value={owner} onChange={(v) => setOwner(v as RoundJobOwner)} options={ROUND_JOB_OWNERS.map((o) => ({ value: o, label: OWNER_LABEL[o] }))} />
        </div>
        <div className="flex items-center gap-2">
          <Checkbox id="wr-job-urgent" checked={urgent} onCheckedChange={(v) => setUrgent(v === true)} />
          <Label htmlFor="wr-job-urgent" className="font-normal">
            Urgent
          </Label>
        </div>
        <Button type="button" variant="outline" onClick={add}>
          <Plus aria-hidden /> Add job
        </Button>
      </div>
      {error && <p className="text-sm text-destructive-foreground">{error}</p>}
    </fieldset>
  );
}
