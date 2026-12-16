"use client";

import { useState, type FormEvent } from "react";
import { cancelAppointment, type AppointmentRow } from "@/lib/data";
import { richTextLength } from "@/lib/utils/rich-text";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RichTextEditor } from "@/components/ui/rich-text-editor";

/** Cancel a booking. Nothing is deleted: the appointment is kept, marked cancelled, with the reason in the audit log. */
export function CancelDialog({ row, onClose }: { row: AppointmentRow | null; onClose: () => void }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();

  function close() {
    setReason("");
    setError(undefined);
    onClose();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!row) return;
    // Count only the words people can see, not formatting tags
    if (richTextLength(reason) < 5) {
      setError("Say why it is cancelled (at least 5 characters)");
      return;
    }
    try {
      cancelAppointment(row.appointment.id, reason.trim());
      close();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <Dialog open={row !== null} onOpenChange={(o) => !o && close()}>
      <DialogContent className="rounded-2xl sm:max-w-md">
        <form onSubmit={submit} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>Cancel appointment</DialogTitle>
            <DialogDescription>
              {row?.patient.name} with {row?.doctorName}.
            </DialogDescription>
          </DialogHeader>
          <FormField id="cancel-reason" label="Reason" error={error}>
            <RichTextEditor id="cancel-reason" rows={2} value={reason} onValueChange={(v) => setReason(v)} placeholder="For example: patient phoned, travelling" aria-invalid={!!error || undefined} />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              Keep it
            </Button>
            <Button type="submit" variant="destructive">
              Cancel appointment
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
