"use client";

import { useState, type FormEvent } from "react";
import { markTriaged, recordVitals, vitalsSchema, type QueueCard } from "@/lib/data";
import { FormField } from "@/components/molecules/form-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

/** The vital signs a nurse takes at triage, with their units. */
const FIELDS = [
  { key: "systolic", label: "Systolic BP", unit: "mmHg" },
  { key: "diastolic", label: "Diastolic BP", unit: "mmHg" },
  { key: "heartRate", label: "Pulse", unit: "/min" },
  { key: "respiratoryRate", label: "Breathing rate", unit: "/min" },
  { key: "temperature", label: "Temperature", unit: "°C" },
  { key: "spo2", label: "Oxygen (SpO₂)", unit: "%" },
  { key: "weight", label: "Weight", unit: "kg" },
  { key: "height", label: "Height", unit: "cm" },
] as const;

type Key = (typeof FIELDS)[number]["key"];

/**
 * Triage: record vitals (saved as LOINC Observations with abnormal flags),
 * then move the patient to "ready for doctor".
 */
export function TriageDialog({ card, onClose }: { card: QueueCard | null; onClose: () => void }) {
  const [values, setValues] = useState<Partial<Record<Key, string>>>({});
  const [error, setError] = useState<string>();

  function close() {
    setValues({});
    setError(undefined);
    onClose();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!card) return;
    // Empty boxes are left out; the rest become numbers
    const numbers = Object.fromEntries(Object.entries(values).filter(([, v]) => v?.trim()).map(([k, v]) => [k, Number(v)]));
    const result = vitalsSchema.safeParse(numbers);
    if (!result.success) {
      const issue = result.error.issues[0];
      const field = FIELDS.find((f) => f.key === issue.path[0]);
      setError(field ? `${field.label}: that value is outside the possible range.` : issue.message);
      return;
    }
    try {
      recordVitals(card.encounter.id, result.data);
      markTriaged(card.encounter.id);
      close();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <Dialog open={card !== null} onOpenChange={(open) => !open && close()}>
      <DialogContent className="rounded-2xl sm:max-w-lg">
        <form onSubmit={submit} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>Take vital signs</DialogTitle>
            <DialogDescription>
              {card?.patient.name}, queue number {card?.appointment.queueNumber}. Fill in what you measured; abnormal values are flagged for the doctor.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            {FIELDS.map((f) => (
              <FormField key={f.key} id={`vital-${f.key}`} label={`${f.label} (${f.unit})`}>
                <Input
                  id={`vital-${f.key}`}
                  inputMode="decimal"
                  value={values[f.key] ?? ""}
                  onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value.replace(/[^\d.]/g, "") }))}
                />
              </FormField>
            ))}
          </div>
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button type="submit">Save and send to doctor</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
