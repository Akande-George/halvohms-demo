"use client";

import { useState, type FormEvent } from "react";
import { voidInvoice, voidReasonSchema } from "@/lib/data";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RichTextEditor } from "@/components/ui/rich-text-editor";

/** Void a bill raised in error. It is kept (never deleted) with the reason in the audit log. Only bills with no payments. */
export function VoidDialog({ invoiceId, invoiceNumber, open, onClose }: { invoiceId: string; invoiceNumber: string; open: boolean; onClose: () => void }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();
  function close() {
    setReason("");
    setError(undefined);
    onClose();
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = voidReasonSchema.safeParse({ reason });
    if (!parsed.success) return setError(parsed.error.issues[0].message);
    try {
      voidInvoice(invoiceId, parsed.data.reason);
      close();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="rounded-2xl sm:max-w-md">
        <form onSubmit={submit} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>Void {invoiceNumber}</DialogTitle>
            <DialogDescription>The bill stays on record, marked void, and the patient no longer owes it.</DialogDescription>
          </DialogHeader>
          <FormField id="void-reason" label="Reason" error={error}>
            <RichTextEditor id="void-reason" rows={3} value={reason} onValueChange={(v) => setReason(v)} placeholder="For example: raised on the wrong patient" aria-invalid={!!error || undefined} />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button type="submit" className="bg-destructive text-white hover:bg-destructive/90">
              Void bill
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
