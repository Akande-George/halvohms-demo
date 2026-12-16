"use client";

import { useState, type FormEvent } from "react";
import { leaveRequestSchema, requestLeave, workingDays, type LeaveBalance } from "@/lib/data";
import type { LeaveType } from "@/lib/types";
import { lagosDate } from "@/lib/utils/time";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import { LEAVE_TYPE } from "./status-labels";

/** Ask for leave. Shows the working days and what will be left before sending. */
export function LeaveRequestDialog({ open, balances, facilityId, onClose }: { open: boolean; balances: LeaveBalance[]; facilityId?: string; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl sm:max-w-lg">{open && <RequestForm balances={balances} facilityId={facilityId} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function RequestForm({ balances, facilityId, onClose }: { balances: LeaveBalance[]; facilityId?: string; onClose: () => void }) {
  const [leaveType, setType] = useState<LeaveType>("annual");
  const [startDate, setStart] = useState("");
  const [endDate, setEnd] = useState("");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const balance = balances.find((b) => b.leaveType === leaveType);
  const days = startDate && endDate && endDate >= startDate ? workingDays(startDate, endDate) : 0;
  const over = !!balance && days > balance.left;

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = leaveRequestSchema.safeParse({ leaveType, startDate, endDate, reason });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      return setErrors(next);
    }
    try {
      requestLeave(parsed.data, facilityId);
      onClose();
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>Request leave</DialogTitle>
        <DialogDescription>HR will approve or reject it. Only working days (Monday to Friday) count.</DialogDescription>
      </DialogHeader>
      <FormField id="lr-type" label="Type of leave" hint={balance ? `${balance.left} of ${balance.entitlement} days left this year` : undefined}>
        <ChoiceSelect id="lr-type" value={leaveType} onChange={(v) => setType(v as LeaveType)} options={balances.map((b) => ({ value: b.leaveType, label: LEAVE_TYPE[b.leaveType] }))} />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="lr-start" label="First day" error={errors.startDate}>
          <Input id="lr-start" type="date" min={leaveType === "sick" ? undefined : lagosDate()} className="h-10" value={startDate} onChange={(e) => setStart(e.target.value)} aria-invalid={!!errors.startDate || undefined} />
        </FormField>
        <FormField id="lr-end" label="Last day" error={errors.endDate}>
          <Input id="lr-end" type="date" min={startDate || undefined} className="h-10" value={endDate} onChange={(e) => setEnd(e.target.value)} aria-invalid={!!errors.endDate || undefined} />
        </FormField>
      </div>
      {days > 0 && (
        <p className={over ? "rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive" : "rounded-lg bg-muted px-3 py-2 text-sm"} aria-live="polite">
          {days} working day{days === 1 ? "" : "s"}.{" "}
          {balance && (over ? `You only have ${balance.left} days left.` : `${balance.left - days} days of ${LEAVE_TYPE[leaveType].toLowerCase()} leave will be left.`)}
        </p>
      )}
      <FormField id="lr-reason" label="Reason" error={errors.reason}>
        <RichTextEditor id="lr-reason" rows={2} value={reason} onValueChange={(v) => setReason(v)} placeholder="For example: family wedding in Ibadan" aria-invalid={!!errors.reason || undefined} />
      </FormField>
      {errors.form && (
        <p role="alert" className="text-sm text-destructive">
          {errors.form}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Send request</Button>
      </DialogFooter>
    </form>
  );
}
