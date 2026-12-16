"use client";

import { useState, type FormEvent } from "react";
import { claimReviewSchema, reviewClaim, type ClaimView } from "@/lib/data";
import { formatNaira } from "@/lib/utils/money";
import { DecisionChoice } from "@/components/molecules/decision-choice";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { RichTextEditor } from "@/components/ui/rich-text-editor";

const OUTCOMES = [
  { value: "approved", label: "Approve in full", description: "Pay everything claimed" },
  { value: "partly-approved", label: "Approve part", description: "Pay a smaller amount and say why" },
  { value: "queried", label: "Query", description: "Ask the hospital for more information" },
  { value: "rejected", label: "Reject", description: "Pay nothing. Say why." },
];

/** HMO rep reviews a submitted claim. */
export function ReviewClaimDialog({ view, open, onClose }: { view: ClaimView; open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-2xl sm:max-w-lg">{open && <ReviewForm view={view} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

type Errors = { outcome?: string; note?: string; approvedNaira?: string; form?: string };

function ReviewForm({ view, onClose }: { view: ClaimView; onClose: () => void }) {
  const [outcome, setOutcome] = useState("");
  const [note, setNote] = useState("");
  const [amount, setAmount] = useState("");
  const [errors, setErrors] = useState<Errors>({});

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = claimReviewSchema.safeParse({ outcome: outcome || undefined, note: note || undefined, approvedNaira: amount ? amount.replace(/,/g, "") : undefined });
    if (!parsed.success) {
      const f = parsed.error.flatten().fieldErrors;
      return setErrors({ outcome: f.outcome?.[0], note: f.note?.[0], approvedNaira: f.approvedNaira?.[0] });
    }
    try {
      reviewClaim(view.claim.id, parsed.data);
      onClose();
    } catch (e) {
      const message = (e as Error).message;
      setErrors(outcome === "partly-approved" ? { approvedNaira: message } : { form: message });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>Review {view.claim.claimNumber}</DialogTitle>
        <DialogDescription>
          {view.patient.name} at {view.facilityName} claims {formatNaira(view.claim.totalKobo)}
          {view.claim.preAuthCode ? ` with PA code ${view.claim.preAuthCode}` : ", with no PA code"}.
        </DialogDescription>
      </DialogHeader>
      <DecisionChoice
        id="claim-outcome"
        legend="Decision"
        value={outcome}
        onChange={(v) => {
          setOutcome(v);
          setErrors({});
        }}
        options={OUTCOMES}
        error={errors.outcome}
      />
      {outcome === "partly-approved" && (
        <FormField id="claim-amount" label="Amount approved (₦)" hint={`Less than ${formatNaira(view.claim.totalKobo)}`} error={errors.approvedNaira}>
          <Input id="claim-amount" inputMode="decimal" className="h-10 tabular-nums" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ""))} aria-invalid={!!errors.approvedNaira || undefined} />
        </FormField>
      )}
      <FormField id="claim-review-note" label={outcome === "approved" ? "Note" : "Reason for the hospital"} optional={outcome === "approved"} error={errors.note ?? errors.form}>
        <RichTextEditor id="claim-review-note" rows={3} value={note} onValueChange={(v) => setNote(v)} aria-invalid={!!errors.note || undefined} />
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
