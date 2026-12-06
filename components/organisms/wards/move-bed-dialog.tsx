"use client";

import { useState, type FormEvent } from "react";
import { getFreeBeds, transferBed, wardRuleProblem } from "@/lib/data";
import type { Patient } from "@/lib/types";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** Move to another free bed in the same facility. Days on the old ward are billed first; the old bed goes for cleaning. */
export function MoveBedDialog({ open, encounterId, facilityId, patient, onClose }: { open: boolean; encounterId: string; facilityId: string; patient: Patient; onClose: () => void }) {
  const [bedId, setBedId] = useState("");
  const [error, setError] = useState<string>();
  const options = open
    ? getFreeBeds(facilityId)
        .filter((b) => !wardRuleProblem(b.ward, patient))
        .map((b) => ({ value: b.bed.id, label: `${b.ward.name}, bed ${b.bed.label}` }))
    : [];

  function close() {
    setBedId("");
    setError(undefined);
    onClose();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!bedId) return setError("Choose a bed");
    try {
      transferBed(encounterId, bedId);
      close();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="rounded-2xl sm:max-w-md">
        <form onSubmit={submit} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>Move bed</DialogTitle>
            <DialogDescription>Only free beds on wards that suit the patient are listed. The old bed goes for cleaning.</DialogDescription>
          </DialogHeader>
          <FormField id="move-bed" label="New bed" error={error} hint={options.length === 0 ? "No suitable bed is free." : undefined}>
            <ChoiceSelect id="move-bed" value={bedId} onChange={setBedId} options={options} placeholder="Choose a free bed" invalid={!!error} />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button type="submit">Move</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
