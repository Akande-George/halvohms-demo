"use client";

import { useState, type FormEvent } from "react";
import { handOverPatient, type TripRow } from "@/lib/data";
import { FormField } from "@/components/molecules/form-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import { PatientPicker, type PickedPatient } from "../patients/patient-picker";

/**
 * Hand the patient over at the emergency department. If they are not on the
 * system the crew can leave the patient empty: they are registered from what
 * the crew know, and front desk completes the details later.
 */
export function HandoverDialog({ row, canSearchPatients, onClose, onDone }: { row: TripRow | null; canSearchPatients: boolean; onClose: () => void; onDone: () => void }) {
  const [patient, setPatient] = useState<PickedPatient | null>(null);
  const [summary, setSummary] = useState("");
  const [error, setError] = useState("");
  const known = row?.patientName;

  function close() {
    setPatient(null);
    setSummary("");
    setError("");
    onClose();
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!row) return;
    try {
      handOverPatient(row.trip.id, { patientId: patient?.id, summary });
      close();
      // The trip is finished: close its window too
      onDone();
    } catch (e) {
      const message = (e as Error).message;
      setError(message.startsWith("[") ? "Give a short handover (at least 15 characters)." : message);
    }
  }

  return (
    <Dialog open={!!row} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-h-[92svh] overflow-y-auto rounded-2xl sm:max-w-lg">
        <form onSubmit={submit} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>Hand over to the emergency team</DialogTitle>
            <DialogDescription>The patient joins the emergency queue with your vitals and care notes, and the ambulance fee goes on the bill.</DialogDescription>
          </DialogHeader>
          {known ? (
            <p className="rounded-lg bg-muted/60 px-3 py-2 text-sm">
              Patient: <span className="font-medium">{known}</span>
            </p>
          ) : canSearchPatients ? (
            <FormField id="patient-search" label="Patient on the system" optional hint={`Leave empty to register them as ${row?.casualtyText ?? "unknown"}; front desk completes the details.`}>
              <PatientPicker value={patient} onChange={setPatient} />
            </FormField>
          ) : null}
          <FormField id="ho-summary" label="Handover" hint="What happened, what you found, what you gave and any change on the way">
            <RichTextEditor id="ho-summary" rows={4} value={summary} onValueChange={(v) => setSummary(v)} />
          </FormField>
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              Not yet
            </Button>
            <Button type="submit">Hand over</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
