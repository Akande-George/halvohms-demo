"use client";

import { useState, type FormEvent } from "react";
import { decidePreAuthorisation, preAuthDecisionSchema, type PreAuthRow } from "@/lib/data";
import { formatNaira } from "@/lib/utils/money";
import { DecisionChoice } from "@/components/molecules/decision-choice";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RichTextEditor } from "@/components/ui/rich-text-editor";

const DECISIONS = [
  { value: "approved", label: "Approve", description: "Issue a PA code the hospital quotes on the claim" },
  { value: "queried", label: "Ask a question", description: "The hospital answers, then it comes back to you" },
  { value: "denied", label: "Deny", description: "Not covered. Say why." },
];

/** HMO rep decides on a pre-authorisation request. */
export function PreAuthDecideDialog({ row, onClose }: { row: PreAuthRow | null; onClose: () => void }) {
  return (
    <Dialog open={!!row} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl sm:max-w-lg">{row && <DecideForm row={row} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function DecideForm({ row, onClose }: { row: PreAuthRow; onClose: () => void }) {
  const [decision, setDecision] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<{ decision?: string; note?: string; form?: string }>({});

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = preAuthDecisionSchema.safeParse({ decision: decision || undefined, note: note || undefined });
    if (!parsed.success) {
      const f = parsed.error.flatten().fieldErrors;
      return setErrors({ decision: f.decision?.[0], note: f.note?.[0] });
    }
    try {
      decidePreAuthorisation(row.preAuth.id, parsed.data);
      onClose();
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>Decide on this request</DialogTitle>
        <DialogDescription>
          {row.patient.name} at {row.facilityName}: {row.preAuth.services.map((s) => s.code.display).join(", ")} ({formatNaira(row.preAuth.totalKobo)}).
        </DialogDescription>
      </DialogHeader>
      <DecisionChoice
        id="pa-decision"
        legend="Decision"
        value={decision}
        onChange={(v) => {
          setDecision(v);
          setErrors({});
        }}
        options={DECISIONS}
        error={errors.decision}
      />
      <FormField id="pa-note" label={decision === "approved" ? "Note to the hospital" : "What the hospital needs to know"} optional={decision === "approved"} error={errors.note ?? errors.form}>
        <RichTextEditor id="pa-note" rows={3} value={note} onValueChange={(v) => setNote(v)} aria-invalid={!!errors.note || undefined} />
      </FormField>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Send decision</Button>
      </DialogFooter>
    </form>
  );
}
