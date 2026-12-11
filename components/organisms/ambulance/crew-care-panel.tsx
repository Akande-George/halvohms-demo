"use client";

import { useState } from "react";
import { addCareNote, crewVitalsSchema, recordCrewVitals } from "@/lib/data";
import { FormField } from "@/components/molecules/form-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const FIELDS = [
  ["systolic", "Systolic BP", "mmHg"],
  ["diastolic", "Diastolic BP", "mmHg"],
  ["heartRate", "Pulse", "/min"],
  ["respiratoryRate", "Breathing", "/min"],
  ["spo2", "Oxygen", "%"],
  ["temperature", "Temperature", "°C"],
  ["gcs", "GCS", "3–15"],
] as const;
type VitalKey = (typeof FIELDS)[number][0];

/** The paramedic or EMT records vitals and care on the way. Medicines are for paramedics only. */
export function CrewCarePanel({ tripId, canGiveMedicines }: { tripId: string; canGiveMedicines: boolean }) {
  const [vitals, setVitals] = useState<Record<VitalKey, string>>({ systolic: "", diastolic: "", heartRate: "", respiratoryRate: "", spo2: "", temperature: "", gcs: "" });
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  function saveVitals() {
    const parsed = crewVitalsSchema.safeParse(vitals);
    if (!parsed.success) return setError(parsed.error.issues[0].message);
    try {
      recordCrewVitals(tripId, vitals);
      setVitals({ systolic: "", diastolic: "", heartRate: "", respiratoryRate: "", spo2: "", temperature: "", gcs: "" });
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function saveNote(kind: "treatment" | "medicine") {
    try {
      addCareNote(tripId, { kind, text: note });
      setNote("");
      setError("");
    } catch (e) {
      setError((e as Error).message.startsWith("[") ? "Write what was done." : (e as Error).message);
    }
  }

  return (
    <section aria-label="Record care" className="space-y-4 rounded-xl border p-4">
      <div>
        <h3 className="mb-2 text-sm font-semibold">Vital signs</h3>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {FIELDS.map(([key, label, unit]) => (
            <FormField key={key} id={`cv-${key}`} label={`${label} (${unit})`}>
              <Input id={`cv-${key}`} inputMode="decimal" value={vitals[key]} onChange={(e) => setVitals({ ...vitals, [key]: e.target.value })} />
            </FormField>
          ))}
        </div>
        <div className="mt-2 flex justify-end">
          <Button variant="outline" onClick={saveVitals}>
            Save vitals
          </Button>
        </div>
      </div>
      <div>
        <FormField id="cv-note" label="Care given" hint={canGiveMedicines ? "First aid, procedures, or a medicine with its dose and route" : "First aid and procedures. Medicines are given by the paramedic."}>
          <Input id="cv-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="For example: oxygen 4 L/min by face mask" />
        </FormField>
        <div className="mt-2 flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={() => saveNote("treatment")}>
            Add care
          </Button>
          {canGiveMedicines && (
            <Button variant="outline" onClick={() => saveNote("medicine")}>
              Add medicine given
            </Button>
          )}
        </div>
      </div>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
    </section>
  );
}
