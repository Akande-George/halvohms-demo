"use client";

import { useState, type FormEvent } from "react";
import { licenceRenewalSchema, renewLicence, type StaffRow } from "@/lib/data";
import { REGULATOR_BY_ROLE, REGULATOR_NAME } from "@/lib/permissions";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

/** Record the renewed practising licence from the regulator's certificate. */
export function LicenceDialog({ row, onClose }: { row: StaffRow | null; onClose: () => void }) {
  return (
    <Dialog open={!!row} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl sm:max-w-md">{row && <LicenceForm row={row} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function LicenceForm({ row, onClose }: { row: StaffRow; onClose: () => void }) {
  const current = row.practitioner.licence;
  const regulator = REGULATOR_BY_ROLE[row.practitioner.role];
  const [number, setNumber] = useState(current?.number ?? "");
  const [issuedDate, setIssued] = useState("");
  const [expiryDate, setExpiry] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = licenceRenewalSchema.safeParse({ number, issuedDate, expiryDate });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      return setErrors(next);
    }
    try {
      renewLicence(row.practitioner.id, parsed.data);
      onClose();
    } catch (e) {
      setErrors({ expiryDate: (e as Error).message });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>Renew licence</DialogTitle>
        <DialogDescription>
          {row.name}, {row.practitioner.title}. {regulator ? `${REGULATOR_NAME[regulator]} (${regulator}).` : ""} Copy the details from the new practising licence.
        </DialogDescription>
      </DialogHeader>
      <FormField id="lic-number" label="Licence number" error={errors.number}>
        <Input id="lic-number" className="h-10 font-mono" value={number} onChange={(e) => setNumber(e.target.value)} aria-invalid={!!errors.number || undefined} />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="lic-issued" label="Issued on" error={errors.issuedDate}>
          <Input id="lic-issued" type="date" className="h-10" value={issuedDate} onChange={(e) => setIssued(e.target.value)} aria-invalid={!!errors.issuedDate || undefined} />
        </FormField>
        <FormField id="lic-expiry" label="Expires on" error={errors.expiryDate}>
          <Input id="lic-expiry" type="date" className="h-10" value={expiryDate} onChange={(e) => setExpiry(e.target.value)} aria-invalid={!!errors.expiryDate || undefined} />
        </FormField>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Save licence</Button>
      </DialogFooter>
    </form>
  );
}
