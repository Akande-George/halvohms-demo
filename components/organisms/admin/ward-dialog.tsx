"use client";

import { useState, type FormEvent } from "react";
import { createWard, createWardSchema, type FacilityDeskRow } from "@/lib/data";
import { nairaToKobo } from "@/lib/utils/money";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { WARD_GENDER, WARD_TYPE } from "./labels";

/** Add a ward: its bays and beds are made for you, and the daily bed charge goes on the price list. */
export function WardDialog({ row, onClose }: { row: FacilityDeskRow | null; onClose: () => void }) {
  return (
    <Dialog open={!!row} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl sm:max-w-lg">{row && <WardForm row={row} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function WardForm({ row, onClose }: { row: FacilityDeskRow; onClose: () => void }) {
  const clinical = row.departments.filter((d) => d.kind === "clinical");
  const [form, setForm] = useState({ name: "", departmentId: clinical[0]?.id ?? "", type: "general", gender: "mixed", naira: "15000", rooms: "2", bedsPerRoom: "4" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));
  const beds = Number(form.rooms) * Number(form.bedsPerRoom) || 0;

  function submit(event: FormEvent) {
    event.preventDefault();
    const naira = Number(form.naira.replace(/[,\s]/g, ""));
    const parsed = createWardSchema.safeParse({
      facilityId: row.facility.id,
      departmentId: form.departmentId,
      name: form.name,
      type: form.type,
      gender: form.gender,
      dailyRateKobo: Number.isFinite(naira) ? nairaToKobo(naira) : -1,
      rooms: Number(form.rooms),
      bedsPerRoom: Number(form.bedsPerRoom),
    });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.path[0] === "dailyRateKobo" ? "Enter the daily charge in naira" : issue.message;
      return setErrors(next);
    }
    try {
      createWard(parsed.data);
      onClose();
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>Add a ward</DialogTitle>
        <DialogDescription>{row.facility.name}. Bays and beds are created for you; the bed charge is added to the price list.</DialogDescription>
      </DialogHeader>
      {clinical.length === 0 ? (
        <p className="rounded-lg bg-warning-tint px-3 py-2 text-sm text-warning-foreground">Add a clinical department first, for example General outpatient or Internal medicine.</p>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="wd-name" label="Ward name" error={errors.name}>
              <Input id="wd-name" className="h-10" value={form.name} onChange={(e) => set("name")(e.target.value)} placeholder="For example: Female surgical ward" aria-invalid={!!errors.name || undefined} />
            </FormField>
            <FormField id="wd-dept" label="Department" error={errors.departmentId}>
              <ChoiceSelect id="wd-dept" value={form.departmentId} onChange={set("departmentId")} options={clinical.map((d) => ({ value: d.id, label: d.name }))} />
            </FormField>
            <FormField id="wd-type" label="Kind of ward">
              <ChoiceSelect id="wd-type" value={form.type} onChange={set("type")} options={Object.entries(WARD_TYPE).map(([value, label]) => ({ value, label }))} />
            </FormField>
            <FormField id="wd-gender" label="Who it is for">
              <ChoiceSelect id="wd-gender" value={form.gender} onChange={set("gender")} options={Object.entries(WARD_GENDER).map(([value, label]) => ({ value, label }))} />
            </FormField>
            <FormField id="wd-rooms" label="Bays" error={errors.rooms}>
              <Input id="wd-rooms" type="number" min={1} max={20} className="h-10" value={form.rooms} onChange={(e) => set("rooms")(e.target.value)} aria-invalid={!!errors.rooms || undefined} />
            </FormField>
            <FormField id="wd-beds" label="Beds in each bay" error={errors.bedsPerRoom}>
              <Input id="wd-beds" type="number" min={1} max={12} className="h-10" value={form.bedsPerRoom} onChange={(e) => set("bedsPerRoom")(e.target.value)} aria-invalid={!!errors.bedsPerRoom || undefined} />
            </FormField>
            <FormField id="wd-rate" label="Daily bed charge (₦)" error={errors.dailyRateKobo} hint={beds ? `${beds} beds in total` : undefined}>
              <Input id="wd-rate" inputMode="numeric" className="h-10" value={form.naira} onChange={(e) => set("naira")(e.target.value)} aria-invalid={!!errors.dailyRateKobo || undefined} />
            </FormField>
          </div>
        </>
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
        <Button type="submit" disabled={clinical.length === 0}>
          Add ward
        </Button>
      </DialogFooter>
    </form>
  );
}
