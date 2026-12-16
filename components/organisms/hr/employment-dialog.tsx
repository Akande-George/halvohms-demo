"use client";

import { useState, type FormEvent } from "react";
import { employmentStatusSchema, setEmploymentStatus } from "@/lib/data";
import type { Practitioner } from "@/lib/types";
import { DecisionChoice, type DecisionOption } from "@/components/molecules/decision-choice";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RichTextEditor } from "@/components/ui/rich-text-editor";

const ALL: Record<"active" | "suspended" | "exited", DecisionOption> = {
  active: { value: "active", label: "Bring back", description: "Can sign in and be rostered again" },
  suspended: { value: "suspended", label: "Suspend", description: "Kept on record, cannot sign in" },
  exited: { value: "exited", label: "Record exit", description: "Has left. The record is kept" },
};

/** Suspend, record an exit or bring someone back. Nothing is deleted. */
export function EmploymentDialog({ staff, open, onClose }: { staff: Practitioner; open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl sm:max-w-lg">{open && <EmploymentForm staff={staff} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function EmploymentForm({ staff, onClose }: { staff: Practitioner; onClose: () => void }) {
  // Only offer moves that make sense from the current status
  const options =
    staff.employmentStatus === "exited" ? [ALL.active] : staff.employmentStatus === "suspended" ? [ALL.active, ALL.exited] : [ALL.suspended, ALL.exited];
  const [status, setStatus] = useState(options.length === 1 ? options[0].value : "");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = employmentStatusSchema.safeParse({ status, reason });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.path[0] === "status" ? "Choose what to do" : issue.message;
      return setErrors(next);
    }
    try {
      setEmploymentStatus(staff.id, parsed.data);
      onClose();
    } catch (e) {
      setErrors({ reason: (e as Error).message });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>Change employment status</DialogTitle>
        <DialogDescription>The reason is kept in the audit log.</DialogDescription>
      </DialogHeader>
      <DecisionChoice id="emp-status" legend="What happens" value={status} onChange={setStatus} options={options} error={errors.status} />
      <FormField id="emp-reason" label="Reason" error={errors.reason}>
        <RichTextEditor id="emp-reason" rows={2} value={reason} onValueChange={(v) => setReason(v)} placeholder="For example: resigned, last working day 30 November" aria-invalid={!!errors.reason || undefined} />
      </FormField>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" className={status === "active" || !status ? undefined : "bg-destructive text-white hover:bg-destructive/90"}>
          Save
        </Button>
      </DialogFooter>
    </form>
  );
}
