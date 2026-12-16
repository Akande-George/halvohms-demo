"use client";

import { useState, type FormEvent } from "react";
import { attendanceCorrectionSchema, correctAttendance, type AttendanceRow } from "@/lib/data";
import { formatDate } from "@/lib/utils/time";
import { DecisionChoice } from "@/components/molecules/decision-choice";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RichTextEditor } from "@/components/ui/rich-text-editor";

const OPTIONS = [
  { value: "present", label: "Present", description: "Was at work on time" },
  { value: "late", label: "Late", description: "Came in after 08:15" },
  { value: "absent", label: "Absent", description: "Did not come to work" },
];

/** HR corrects one person's day, with a reason that stays on the record. */
export function AttendanceDialog({ row, date, onClose }: { row: AttendanceRow | null; date: string; onClose: () => void }) {
  return (
    <Dialog open={!!row} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl sm:max-w-md">{row && <CorrectionForm row={row} date={date} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function CorrectionForm({ row, date, onClose }: { row: AttendanceRow; date: string; onClose: () => void }) {
  const current = row.status === "present" || row.status === "late" || row.status === "absent" ? row.status : "";
  const [status, setStatus] = useState<string>(current);
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = attendanceCorrectionSchema.safeParse({ status, note });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.path[0] === "status" ? "Choose what happened" : issue.message;
      return setErrors(next);
    }
    try {
      correctAttendance(row.practitioner.id, date, parsed.data);
      onClose();
    } catch (e) {
      setErrors({ note: (e as Error).message });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>Correct attendance</DialogTitle>
        <DialogDescription>
          {row.name} on {formatDate(date)}. The reason is kept on the record and in the audit log.
        </DialogDescription>
      </DialogHeader>
      <DecisionChoice id="att-status" legend="What happened" value={status} onChange={setStatus} options={OPTIONS} error={errors.status} />
      <FormField id="att-note" label="Reason for the correction" error={errors.note}>
        <RichTextEditor id="att-note" rows={2} value={note} onValueChange={(v) => setNote(v)} placeholder="For example: forgot to clock in, confirmed by the ward manager" aria-invalid={!!errors.note || undefined} />
      </FormField>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Save correction</Button>
      </DialogFooter>
    </form>
  );
}
