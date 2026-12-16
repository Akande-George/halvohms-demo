"use client";

import { useState, type FormEvent } from "react";
import { OctagonX, TriangleAlert } from "lucide-react";
import { addOnCall, checkOnCall, ON_CALL_COVER, onCallSchema, type OnCallWeek } from "@/lib/data";
import type { OnCallCover } from "@/lib/types";
import { formatDate } from "@/lib/utils/time";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { DecisionChoice } from "@/components/molecules/decision-choice";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { RichTextEditor } from "@/components/ui/rich-text-editor";

export interface OnCallDraft {
  date: string;
  facilityId: string;
  facilityName: string;
}

const COVERS = (Object.keys(ON_CALL_COVER) as OnCallCover[]).map((c) => ({ value: c, label: ON_CALL_COVER[c].label, description: ON_CALL_COVER[c].hours }));

/** Put someone on call for a night (or 24 hours) at one facility. */
export function OnCallDialog({ draft, week, onClose }: { draft: OnCallDraft | null; week: OnCallWeek; onClose: () => void }) {
  return (
    <Dialog open={!!draft} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl sm:max-w-lg">{draft && <OnCallForm draft={draft} week={week} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function OnCallForm({ draft, week, onClose }: { draft: OnCallDraft; week: OnCallWeek; onClose: () => void }) {
  const people = week.candidates.filter((c) => c.facilityIds.includes(draft.facilityId));
  const [practitionerId, setPerson] = useState("");
  const [cover, setCover] = useState<string>("night");
  const [specialty, setSpecialty] = useState("");
  const [overrideReason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const conflicts = practitionerId ? checkOnCall({ practitionerId, date: draft.date, cover: cover as OnCallCover, specialty }, draft.facilityId) : [];
  const blocks = conflicts.filter((c) => c.severity === "block");
  const warnings = conflicts.filter((c) => c.severity === "warn");

  function choosePerson(id: string) {
    setPerson(id);
    // Start from their specialty; the roster manager can change it
    setSpecialty(people.find((p) => p.id === id)?.specialty ?? "General medical cover");
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = onCallSchema.safeParse({ practitionerId, date: draft.date, cover, specialty, overrideReason: warnings.length ? overrideReason : undefined });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      return setErrors(next);
    }
    if (warnings.length && !parsed.data.overrideReason) return setErrors({ overrideReason: "Give a reason to save this anyway" });
    try {
      addOnCall(parsed.data, draft.facilityId);
      onClose();
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>Put someone on call</DialogTitle>
        <DialogDescription>
          {draft.facilityName}, night of {formatDate(draft.date)}.
        </DialogDescription>
      </DialogHeader>
      <FormField id="oc-person" label="Who is on call" error={errors.practitionerId}>
        <ChoiceSelect id="oc-person" value={practitionerId} onChange={choosePerson} placeholder="Choose a clinician" options={people.map((p) => ({ value: p.id, label: `${p.name} · ${p.roleLabel}` }))} />
      </FormField>
      <FormField id="oc-specialty" label="Covers" error={errors.specialty} hint="For example: Obstetrics, General medical cover">
        <Input id="oc-specialty" className="h-10" value={specialty} onChange={(e) => setSpecialty(e.target.value)} aria-invalid={!!errors.specialty || undefined} />
      </FormField>
      <DecisionChoice id="oc-cover" legend="Hours" value={cover} onChange={setCover} options={COVERS} />

      {blocks.map((c, i) => (
        <p key={`b${i}`} role="alert" className="flex items-start gap-2 rounded-lg bg-destructive-tint px-3 py-2 text-sm text-destructive-foreground">
          <OctagonX aria-hidden className="mt-0.5 size-4 shrink-0" /> {c.message}
        </p>
      ))}
      {blocks.length === 0 && warnings.length > 0 && (
        <div className="space-y-2 rounded-lg bg-warning-tint p-3 text-sm text-warning-foreground">
          {warnings.map((c, i) => (
            <p key={`w${i}`} className="flex items-start gap-2">
              <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" /> {c.message}
            </p>
          ))}
          <FormField id="oc-reason" label="Reason to save it anyway" error={errors.overrideReason}>
            <RichTextEditor id="oc-reason" rows={2} className="bg-card text-foreground" value={overrideReason} onValueChange={(v) => setReason(v)} placeholder="For example: only obstetrician available this weekend" />
          </FormField>
        </div>
      )}
      {errors.form && (
        <p role="alert" className="text-sm text-destructive">
          {errors.form}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={blocks.length > 0}>
          {warnings.length ? "Save anyway" : "Put on call"}
        </Button>
      </DialogFooter>
    </form>
  );
}
