"use client";

import { useState, type FormEvent } from "react";
import { OctagonX, TriangleAlert } from "lucide-react";
import { addShift, checkShift, SHIFT_HOURS, shiftSchema, type RosterRow, type RosterWeek } from "@/lib/data";
import type { ShiftType } from "@/lib/types";
import { formatDayShort, lagosDate } from "@/lib/utils/time";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { DecisionChoice } from "@/components/molecules/decision-choice";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RichTextEditor } from "@/components/ui/rich-text-editor";

export interface ShiftDraft {
  practitionerId?: string;
  date?: string;
}

const TYPES = (Object.keys(SHIFT_HOURS) as ShiftType[]).map((t) => ({ value: t, label: SHIFT_HOURS[t].label, description: `${SHIFT_HOURS[t].start} to ${SHIFT_HOURS[t].end}` }));

/**
 * Add a shift. Problems show as you choose: red ones stop the shift (leave,
 * expired licence), amber ones need a reason to save anyway.
 */
export function ShiftDialog({ draft, week, onClose }: { draft: ShiftDraft | null; week: RosterWeek; onClose: () => void }) {
  return (
    <Dialog open={!!draft} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl sm:max-w-lg">{draft && <ShiftForm draft={draft} week={week} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function ShiftForm({ draft, week, onClose }: { draft: ShiftDraft; week: RosterWeek; onClose: () => void }) {
  const today = lagosDate();
  // Only people this user may rota (a Matron sees her own team)
  const people = week.rows.filter((r) => (r.practitioner.employmentStatus === "active" || r.practitioner.employmentStatus === "on-leave") && (!week.myTeam || week.myTeam.includes(r.practitioner.id)));
  const [practitionerId, setPerson] = useState(draft.practitionerId ?? "");
  const person: RosterRow | undefined = people.find((r) => r.practitioner.id === practitionerId);
  const [departmentId, setDepartment] = useState(person?.practitioner.departmentId ?? "");
  const [date, setDate] = useState(draft.date && draft.date >= today ? draft.date : (week.days.find((d) => d >= today) ?? ""));
  const [shiftType, setType] = useState<string>("");
  const [overrideReason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Departments at the facilities this person works in
  const departments = person ? week.departments.filter((d) => person.practitioner.facilityIds.includes(d.facilityId)) : [];
  const conflicts = practitionerId && date && shiftType ? checkShift({ practitionerId, date, shiftType: shiftType as ShiftType }) : [];
  const blocks = conflicts.filter((c) => c.severity === "block");
  const warnings = conflicts.filter((c) => c.severity === "warn");

  function choosePerson(id: string) {
    setPerson(id);
    setDepartment(people.find((r) => r.practitioner.id === id)?.practitioner.departmentId ?? "");
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = shiftSchema.safeParse({ practitionerId, departmentId, date, shiftType, overrideReason: warnings.length ? overrideReason : undefined });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      return setErrors(next);
    }
    if (warnings.length && !parsed.data.overrideReason) return setErrors({ overrideReason: "Give a reason to save this shift anyway" });
    try {
      const facilityId = week.departments.find((d) => d.id === departmentId)?.facilityId;
      addShift(parsed.data, facilityId);
      onClose();
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>Add a shift</DialogTitle>
        <DialogDescription>Leave, licences and rest after nights are checked as you choose.</DialogDescription>
      </DialogHeader>
      <FormField id="sh-person" label="Staff member" error={errors.practitionerId}>
        <ChoiceSelect id="sh-person" value={practitionerId} onChange={choosePerson} placeholder="Choose someone" options={people.map((r) => ({ value: r.practitioner.id, label: `${r.name} · ${r.roleLabel}` }))} />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="sh-date" label="Day" error={errors.date}>
          <ChoiceSelect id="sh-date" value={date} onChange={setDate} options={week.days.filter((d) => d >= today).map((d) => ({ value: d, label: formatDayShort(d) }))} />
        </FormField>
        <FormField id="sh-dept" label="Department" error={errors.departmentId}>
          <ChoiceSelect id="sh-dept" value={departmentId} onChange={setDepartment} placeholder="Choose a department" options={departments.map((d) => ({ value: d.id, label: d.name }))} />
        </FormField>
      </div>
      <DecisionChoice id="sh-type" legend="Shift" value={shiftType} onChange={setType} options={TYPES} error={errors.shiftType} />

      {blocks.map((c, i) => (
        <p key={`b${i}`} role="alert" className="flex items-start gap-2 rounded-lg bg-destructive-tint px-3 py-2 text-sm text-destructive-foreground">
          <OctagonX aria-hidden className="mt-0.5 size-4 shrink-0" /> {c.message}
        </p>
      ))}
      {blocks.length === 0 && warnings.length > 0 && (
        <div className="space-y-2 rounded-lg bg-warning-tint p-3 text-sm text-warning-foreground">
          {warnings.map((c, i) => (
            <p key={`w${i}`} className="flex items-start gap-2">
              <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" /> {c.message}
            </p>
          ))}
          <FormField id="sh-reason" label="Reason to save it anyway" error={errors.overrideReason}>
            <RichTextEditor id="sh-reason" rows={2} className="bg-card text-foreground" value={overrideReason} onValueChange={(v) => setReason(v)} placeholder="For example: two nurses on sick leave, cover agreed with matron" />
          </FormField>
        </div>
      )}
      {errors.form && (
        <p role="alert" className="text-sm text-destructive">
          {errors.form}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={blocks.length > 0}>
          {warnings.length ? "Save anyway" : "Add shift"}
        </Button>
      </DialogFooter>
    </form>
  );
}
