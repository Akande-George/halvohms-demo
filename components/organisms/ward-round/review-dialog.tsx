"use client";

import { useState, type FormEvent } from "react";
import { CHECKLIST_ITEMS, ESCALATION_PLANS, ROUND_DECISIONS, saveRoundReview, wardRoundReviewSchema, type RoundJobInput, type RoundPatient, type WardRoundView } from "@/lib/data";
import type { EscalationPlan, RoundChecklist, RoundDecision } from "@/lib/types";
import { addDays, lagosDate } from "@/lib/utils/time";
import { PERMANENT_NOTE, SummaryList, useConfirm } from "@/components/molecules/confirm-provider";
import { CheckRow } from "@/components/molecules/check-row";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { JobBuilder } from "./job-builder";
import { DECISION_LABEL, ESCALATION_LABEL } from "./round-labels";

const NOT_CHECKED: RoundChecklist = { vte: false, antibiotics: false, lines: false, fluids: false, nutrition: false, pain: false, mobility: false, pressureAreas: false };

/** Record today's ward round review for one patient. `onSaved(next)` says whether to move on to the next bed. */
export function ReviewDialog({ patient, view, hasNext, onClose, onSaved }: { patient: RoundPatient | null; view: WardRoundView; hasNext: boolean; onClose: () => void; onSaved: (goNext: boolean) => void }) {
  return (
    <Dialog open={!!patient} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[94dvh] overflow-y-auto rounded-2xl sm:max-w-3xl">{patient && <ReviewForm patient={patient} view={view} hasNext={hasNext} onClose={onClose} onSaved={onSaved} />}</DialogContent>
    </Dialog>
  );
}

type TextKey = "progress" | "examination" | "impression" | "plan";

function ReviewForm({ patient, view, hasNext, onClose, onSaved }: { patient: RoundPatient; view: WardRoundView; hasNext: boolean; onClose: () => void; onSaved: (goNext: boolean) => void }) {
  const confirm = useConfirm();
  const last = patient.lastReview;
  // The impression and escalation plan carry over from the last review, ready to edit
  const [text, setText] = useState<Record<TextKey, string>>({ progress: "", examination: "", impression: last?.impression ?? "", plan: "" });
  const [checklist, setChecklist] = useState<RoundChecklist>(NOT_CHECKED);
  const [escalation, setEscalation] = useState<EscalationPlan | "">(last?.escalation ?? "");
  const [decision, setDecision] = useState<RoundDecision | "">("");
  const [expectedDischarge, setExpected] = useState("");
  const [teamIds, setTeam] = useState<string[]>([]);
  const [jobs, setJobs] = useState<RoundJobInput[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [goNext, setGoNext] = useState(hasNext);

  const area = (key: TextKey, rows = 2) => ({
    id: `wr-${key}`,
    rows,
    value: text[key],
    onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => setText((t) => ({ ...t, [key]: e.target.value })),
    "aria-invalid": !!errors[key] || undefined,
  });

  async function submit(event: FormEvent) {
    event.preventDefault();
    const input = { ...text, checklist, escalation, decision, expectedDischarge, teamIds, jobs };
    const parsed = wardRoundReviewSchema.safeParse(input);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      return setErrors(next);
    }
    setErrors({});
    const open = CHECKLIST_ITEMS.filter(([key]) => !checklist[key]).length;
    const ok = await confirm({
      title: "Save this review?",
      description: `${PERMANENT_NOTE} Jobs appear on the ward round list for the team to tick off.`,
      confirmLabel: "Save review",
      kind: "permanent",
      details: (
        <SummaryList
          rows={[
            ["Patient", `${patient.patient.name}, bed ${patient.bedLabel}`],
            ["Decision", DECISION_LABEL[decision as RoundDecision]],
            ["Escalation", ESCALATION_LABEL[escalation as EscalationPlan]],
            ["Checklist", open ? `${open} item${open === 1 ? "" : "s"} need action` : "All fine"],
            ["Jobs", String(jobs.length)],
          ]}
        />
      ),
    });
    if (!ok) return;
    try {
      saveRoundReview(patient.encounterId, parsed.data);
      onSaved(goNext);
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <DialogHeader>
        <DialogTitle>
          Review: {patient.patient.name}, bed {patient.bedLabel}
        </DialogTitle>
        <DialogDescription>
          Day {patient.day} of stay · NEWS2 {patient.news.measured ? patient.news.score : "not available"}. Write in short, clear sentences; the whole team reads this.
        </DialogDescription>
      </DialogHeader>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">On the round today</legend>
        <ul className="grid max-h-36 gap-1.5 overflow-y-auto rounded-lg border p-3 sm:grid-cols-2">
          {view.team.map((p) => (
            <li key={p.id} className="flex items-center gap-2">
              <Checkbox id={`wr-team-${p.id}`} checked={teamIds.includes(p.id)} onCheckedChange={(v) => setTeam((list) => (v === true ? [...list, p.id] : list.filter((x) => x !== p.id)))} />
              <Label htmlFor={`wr-team-${p.id}`} className="font-normal">
                {p.name} <span className="text-xs text-muted-foreground">· {p.roleLabel}</span>
              </Label>
            </li>
          ))}
        </ul>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="wr-progress" label="Progress since last review (S)" optional error={errors.progress}>
          <Textarea {...area("progress")} placeholder="How they feel, events overnight" />
        </FormField>
        <FormField id="wr-examination" label="Examination (O)" optional error={errors.examination}>
          <Textarea {...area("examination")} placeholder="Findings today" />
        </FormField>
        <FormField id="wr-impression" label="Impression (A)" error={errors.impression}>
          <Textarea {...area("impression")} placeholder="For example: Pneumonia, improving" />
        </FormField>
        <FormField id="wr-plan" label="Plan (P)" error={errors.plan}>
          <Textarea {...area("plan", 3)} placeholder="Treatment changes, tests, what to watch for" />
        </FormField>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Safety checklist</legend>
        <p className="text-xs text-muted-foreground">Tick each item that has been reviewed and is fine. Anything left unticked shows as needing action.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {CHECKLIST_ITEMS.map(([key, label]) => (
            <CheckRow key={key} id={`wr-check-${key}`} label={label} checked={checklist[key]} onChange={(v) => setChecklist((c) => ({ ...c, [key]: v }))} />
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-3">
        <FormField id="wr-escalation" label="Escalation plan" error={errors.escalation}>
          <ChoiceSelect id="wr-escalation" value={escalation} onChange={(v) => setEscalation(v as EscalationPlan)} options={ESCALATION_PLANS.map((e) => ({ value: e, label: ESCALATION_LABEL[e] }))} invalid={!!errors.escalation} />
        </FormField>
        <FormField id="wr-decision" label="Decision today" error={errors.decision}>
          <ChoiceSelect id="wr-decision" value={decision} onChange={(v) => setDecision(v as RoundDecision)} options={ROUND_DECISIONS.map((d) => ({ value: d, label: DECISION_LABEL[d] }))} invalid={!!errors.decision} />
        </FormField>
        {decision === "discharge-soon" && (
          <FormField id="wr-edd" label="Expected discharge" error={errors.expectedDischarge}>
            <Input id="wr-edd" type="date" min={addDays(lagosDate(), 1)} value={expectedDischarge} onChange={(e) => setExpected(e.target.value)} aria-invalid={!!errors.expectedDischarge || undefined} />
          </FormField>
        )}
      </div>

      <JobBuilder jobs={jobs} onChange={setJobs} />

      {errors.form && (
        <p role="alert" className="rounded-lg bg-destructive-tint px-3 py-2 text-sm text-destructive-foreground">
          {errors.form}
        </p>
      )}
      <DialogFooter className="items-center gap-3 sm:justify-between">
        {hasNext ? (
          <div className="flex items-center gap-2">
            <Checkbox id="wr-next" checked={goNext} onCheckedChange={(v) => setGoNext(v === true)} />
            <Label htmlFor="wr-next" className="font-normal">
              Then go to the next patient
            </Label>
          </div>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit">Save review</Button>
        </div>
      </DialogFooter>
    </form>
  );
}
