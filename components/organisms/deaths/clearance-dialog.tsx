"use client";

import { useState, type FormEvent } from "react";
import { recordPoliceClearance, type MortuaryRow } from "@/lib/data";
import { FormField } from "@/components/molecules/form-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

/** Record that the police (and coroner) have cleared a coroner case for release. */
export function ClearanceDialog({ row, onClose }: { row: MortuaryRow | null; onClose: () => void }) {
  const [officer, setOfficer] = useState("");
  const [reference, setReference] = useState("");
  const [error, setError] = useState("");
  function close() {
    setOfficer("");
    setReference("");
    setError("");
    onClose();
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!row) return;
    try {
      recordPoliceClearance(row.mortuaryCase.id, officer, reference);
      close();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <Dialog open={!!row} onOpenChange={(o) => !o && close()}>
      <DialogContent className="rounded-2xl sm:max-w-md">
        <form onSubmit={submit} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>Police clearance</DialogTitle>
            <DialogDescription>{row && `${row.patientName} (${row.mortuaryCase.tagNumber}). Record the officer and reference on the police release letter.`}</DialogDescription>
          </DialogHeader>
          <FormField id="clr-officer" label="Police officer">
            <Input id="clr-officer" value={officer} onChange={(e) => setOfficer(e.target.value)} placeholder="For example: Insp. Bala Musa" />
          </FormField>
          <FormField id="clr-ref" label="Police reference">
            <Input id="clr-ref" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="For example: KW/ILR/RTA/2291" />
          </FormField>
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button type="submit">Record clearance</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
