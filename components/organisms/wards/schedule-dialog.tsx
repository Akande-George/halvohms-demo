"use client";

import { useState, type FormEvent } from "react";
import { scheduleDoses, scheduleSchema, suggestSchedule } from "@/lib/data";
import type { MedicationRequest } from "@/lib/types";
import { lagosToIso } from "@/lib/utils/time";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

/** "2026-12-06T14:00" in Lagos time (always UTC+1, no daylight saving), for a datetime-local input. */
function toLagosInput(iso: string): string {
  return new Date(Date.parse(iso) + 60 * 60_000).toISOString().slice(0, 16);
}

/** Put a prescription on the drug chart: first dose, how many hours apart, and how many doses. Filled in from the prescription. */
export function ScheduleDialog({ request, onClose }: { request: MedicationRequest | null; onClose: () => void }) {
  return (
    <Dialog open={request !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl sm:max-w-md">{request && <ScheduleForm key={request.id} request={request} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function ScheduleForm({ request, onClose }: { request: MedicationRequest; onClose: () => void }) {
  const hint = suggestSchedule(request.frequency, request.durationDays);
  const [first, setFirst] = useState(toLagosInput(hint.firstDoseAt));
  const [every, setEvery] = useState(String(hint.everyHours));
  const [count, setCount] = useState(String(hint.count));
  const [errors, setErrors] = useState<{ firstDoseAt?: string; everyHours?: string; count?: string; form?: string }>({});

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = scheduleSchema.safeParse({ firstDoseAt: first, everyHours: every, count });
    if (!parsed.success) {
      const f = parsed.error.flatten().fieldErrors;
      setErrors({ firstDoseAt: f.firstDoseAt?.[0], everyHours: f.everyHours?.[0], count: f.count?.[0] });
      return;
    }
    try {
      scheduleDoses(request.id, lagosToIso(parsed.data.firstDoseAt.slice(0, 10), parsed.data.firstDoseAt.slice(11, 16)), parsed.data.everyHours, parsed.data.count);
      onClose();
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>Add to drug chart</DialogTitle>
        <DialogDescription>
          {request.genericName} {request.strength}: {request.dose}, {request.frequency}, {request.route}, for {request.durationDays} days.
        </DialogDescription>
      </DialogHeader>
      <FormField id="sched-first" label="First dose (Lagos time)" error={errors.firstDoseAt}>
        <Input id="sched-first" type="datetime-local" className="h-10" value={first} onChange={(e) => setFirst(e.target.value)} />
      </FormField>
      <div className="grid grid-cols-2 gap-3">
        <FormField id="sched-every" label="Every (hours)" error={errors.everyHours}>
          <Input id="sched-every" inputMode="decimal" className="h-10" value={every} onChange={(e) => setEvery(e.target.value)} />
        </FormField>
        <FormField id="sched-count" label="Number of doses" error={errors.count}>
          <Input id="sched-count" inputMode="numeric" className="h-10" value={count} onChange={(e) => setCount(e.target.value)} />
        </FormField>
      </div>
      {errors.form && (
        <p role="alert" className="text-sm font-medium text-destructive-foreground">
          {errors.form}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Add doses</Button>
      </DialogFooter>
    </form>
  );
}
