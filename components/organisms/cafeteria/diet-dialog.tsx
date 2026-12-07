"use client";

import { useState, type FormEvent } from "react";
import { DIET_TYPES, dietOrderSchema, setDietOrder, type MealPatient } from "@/lib/data";
import type { DietType } from "@/lib/types";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { DIET_LABEL } from "./cafeteria-labels";

/** A nurse or doctor orders a patient's hospital diet. The kitchen sees it straight away. */
export function DietDialog({ patient, onClose }: { patient: MealPatient | null; onClose: () => void }) {
  return (
    <Dialog open={!!patient} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl sm:max-w-md">{patient && <DietForm key={patient.encounterId} patient={patient} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function DietForm({ patient, onClose }: { patient: MealPatient; onClose: () => void }) {
  const [diet, setDiet] = useState<DietType>(patient.diet);
  const [note, setNote] = useState(patient.note ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = dietOrderSchema.safeParse({ diet, note });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      return setErrors(next);
    }
    try {
      setDietOrder(patient.encounterId, parsed.data);
      onClose();
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>
          Diet for {patient.name}, bed {patient.bed}
        </DialogTitle>
        <DialogDescription>{patient.allergies.length ? `Allergies: ${patient.allergies.join(", ")}.` : "No known allergies."} The kitchen sees the new diet straight away.</DialogDescription>
      </DialogHeader>
      <FormField id="diet-type" label="Diet" error={errors.diet}>
        <ChoiceSelect id="diet-type" value={diet} onChange={(v) => setDiet(v as DietType)} options={DIET_TYPES.map((d) => ({ value: d, label: DIET_LABEL[d] }))} invalid={!!errors.diet} />
      </FormField>
      <FormField id="diet-note" label="Note for the kitchen" optional error={errors.note}>
        <Input id="diet-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="For example: Small portions, no pepper" />
      </FormField>
      {errors.form && (
        <p role="alert" className="rounded-lg bg-destructive-tint px-3 py-2 text-sm text-destructive-foreground">
          {errors.form}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Save diet</Button>
      </DialogFooter>
    </form>
  );
}
