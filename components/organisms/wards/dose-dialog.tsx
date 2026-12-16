"use client";

import { PERMANENT_NOTE, SummaryList, useConfirm } from "@/components/molecules/confirm-provider";
import { useState, type FormEvent } from "react";
import { recordAdministration, type ChartDose } from "@/lib/data";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RichText } from "@/components/ui/rich-text";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import { richTextLength } from "@/lib/utils/rich-text";

const OUTCOMES = [
  { value: "refused", label: "Patient refused" },
  { value: "held", label: "Held (e.g. nil by mouth, low BP)" },
  { value: "missed", label: "Missed" },
];

/** A dose that was not given: why, with a note. Giving a dose is a single click on the chart. */
export function DoseDialog({ dose, onClose }: { dose: ChartDose | null; onClose: () => void }) {
  const [outcome, setOutcome] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<{ outcome?: string; note?: string }>({});
  const confirm = useConfirm();

  function close() {
    setOutcome("");
    setNote("");
    setError({});
    onClose();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!dose) return;
    // The note may be rich text: count only the words people can see
    const tooShort = richTextLength(note) < 3;
    if (!outcome || tooShort) {
      return setError({ outcome: outcome ? undefined : "Choose what happened", note: tooShort ? "Add a short note, e.g. patient vomiting, doctor informed" : undefined });
    }
    const ok = await confirm({
      title: `Record this dose as ${outcome}?`,
      description: PERMANENT_NOTE,
      confirmLabel: "Record",
      kind: "permanent",
      details: <SummaryList rows={[["Medicine", dose.drug], ["Outcome", outcome], ["Reason", <RichText key="reason" value={note.trim()} />]]} />,
    });
    if (!ok) return;
    try {
      recordAdministration(dose.dose.id, outcome as "refused" | "held" | "missed", note.trim());
      close();
    } catch (e) {
      setError({ note: (e as Error).message });
    }
  }

  return (
    <Dialog open={dose !== null} onOpenChange={(o) => !o && close()}>
      <DialogContent className="rounded-2xl sm:max-w-md">
        <form onSubmit={submit} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>Dose not given</DialogTitle>
            <DialogDescription>
              {dose?.drug}, {dose?.instruction}.
            </DialogDescription>
          </DialogHeader>
          <FormField id="dose-outcome" label="What happened" error={error.outcome}>
            <ChoiceSelect id="dose-outcome" value={outcome} onChange={setOutcome} options={OUTCOMES} invalid={!!error.outcome} />
          </FormField>
          <FormField id="dose-note" label="Note" error={error.note}>
            <RichTextEditor id="dose-note" rows={2} value={note} onValueChange={(v) => setNote(v)} aria-invalid={!!error.note || undefined} />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button type="submit">Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
