"use client";

import { useState, type FormEvent } from "react";
import { stockReasonSchema } from "@/lib/data";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RichTextEditor } from "@/components/ui/rich-text-editor";

/**
 * "Say why" dialog for rejecting or cancelling something (a requisition, a
 * transfer, an order, a leave request). The record is kept with the reason;
 * nothing is deleted. The reason needs at least 5 characters.
 */
export function ReasonDialog({
  open,
  title,
  description,
  confirmLabel,
  placeholder,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  placeholder: string;
  /** Do the action. Throw to show the error in the dialog. */
  onConfirm: (reason: string) => void;
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();
  function close() {
    setReason("");
    setError(undefined);
    onClose();
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = stockReasonSchema.safeParse({ reason });
    if (!parsed.success) return setError(parsed.error.issues[0].message);
    try {
      onConfirm(parsed.data.reason);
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
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <FormField id="reason-text" label="Reason" error={error}>
            <RichTextEditor id="reason-text" rows={3} value={reason} onValueChange={(v) => setReason(v)} placeholder={placeholder} aria-invalid={!!error || undefined} />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              Go back
            </Button>
            <Button type="submit" className="bg-destructive text-white hover:bg-destructive/90">
              {confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
