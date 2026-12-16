"use client";

import { useState, type FormEvent } from "react";
import { submitClaim, type ClaimView } from "@/lib/data";
import { formatNaira } from "@/lib/utils/money";
import { richTextLength } from "@/lib/utils/rich-text";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RichText } from "@/components/ui/rich-text";
import { RichTextEditor } from "@/components/ui/rich-text-editor";

/** Send a draft claim to the HMO, or answer the HMO's query and send it back. */
export function SubmitClaimDialog({ view, open, onClose }: { view: ClaimView; open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl sm:max-w-lg">{open && <SubmitForm view={view} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function SubmitForm({ view, onClose }: { view: ClaimView; onClose: () => void }) {
  const queried = view.claim.claimStatus === "queried";
  const [note, setNote] = useState("");
  const [error, setError] = useState<string>();
  // The HMO's question is the note on the latest "queried" step
  const question = [...view.history].reverse().find((h) => h.status === "queried")?.note;
  const dx = view.claim.diagnosis.length;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (queried && richTextLength(note) < 5) return setError("Answer the HMO's query before sending the claim back.");
    try {
      submitClaim(view.claim.id, note);
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>{queried ? "Answer the query and resubmit" : `Submit to ${view.payerName}`}</DialogTitle>
        <DialogDescription>
          {view.claim.claimNumber} for {view.patient.name}: {formatNaira(view.claim.totalKobo)}, {dx} diagnos{dx === 1 ? "is" : "es"}
          {view.claim.preAuthCode ? `, PA code ${view.claim.preAuthCode}` : ""}.
        </DialogDescription>
      </DialogHeader>
      {queried && question && (
        <blockquote className="rounded-lg bg-warning-tint px-3 py-2 text-sm text-warning-foreground">
          <span className="block text-xs font-medium">The HMO asked</span>
          <RichText value={question} />
        </blockquote>
      )}
      {view.warnings.length > 0 && (
        <ul className="list-disc space-y-0.5 pl-5 text-sm text-warning-foreground">
          {view.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
      <FormField id="claim-note" label={queried ? "Your answer" : "Cover note"} optional={!queried} error={error}>
        <RichTextEditor id="claim-note" rows={3} value={note} onValueChange={(v) => setNote(v)} aria-invalid={!!error || undefined} />
      </FormField>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">{queried ? "Send back to HMO" : "Submit claim"}</Button>
      </DialogFooter>
    </form>
  );
}
