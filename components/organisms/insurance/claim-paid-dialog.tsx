"use client";

import { useState, type FormEvent } from "react";
import { claimPaidSchema, markClaimPaid, type ClaimView } from "@/lib/data";
import { formatNaira } from "@/lib/utils/money";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

/** The HMO's money has arrived: record the bank reference and close the claim. */
export function ClaimPaidDialog({ view, open, onClose }: { view: ClaimView; open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl sm:max-w-md">{open && <PaidForm view={view} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function PaidForm({ view, onClose }: { view: ClaimView; onClose: () => void }) {
  const [reference, setReference] = useState("");
  const [error, setError] = useState<string>();

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = claimPaidSchema.safeParse({ reference });
    if (!parsed.success) return setError(parsed.error.issues[0].message);
    try {
      markClaimPaid(view.claim.id, parsed.data);
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>Record HMO payment</DialogTitle>
        <DialogDescription>
          {view.payerName} approved {formatNaira(view.approvedKobo)} on {view.claim.claimNumber}. Enter the reference from the bank statement or remittance advice.
        </DialogDescription>
      </DialogHeader>
      <FormField id="claim-paid-ref" label="Payment reference" error={error}>
        <Input id="claim-paid-ref" className="h-10 font-mono" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="e.g. HHM-PMT-448120" aria-invalid={!!error || undefined} />
      </FormField>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Mark as paid</Button>
      </DialogFooter>
    </form>
  );
}
