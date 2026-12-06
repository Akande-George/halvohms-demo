"use client";

import { useState, type FormEvent } from "react";
import { addDepartment, facilityDetailsSchema, STANDARD_DEPARTMENTS, updateFacility, type FacilityDeskRow } from "@/lib/data";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

/** Change a facility's name, Health Facility Registry ID or phone. */
export function DetailsDialog({ row, onClose }: { row: FacilityDeskRow | null; onClose: () => void }) {
  return (
    <Dialog open={!!row} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl sm:max-w-md">{row && <DetailsForm row={row} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function DetailsForm({ row, onClose }: { row: FacilityDeskRow; onClose: () => void }) {
  const f = row.facility;
  const [form, setForm] = useState({ name: f.name, nhfrId: f.nhfrId, phone: f.phone });
  const [errors, setErrors] = useState<Record<string, string>>({});

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = facilityDetailsSchema.safeParse(form);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      return setErrors(next);
    }
    try {
      updateFacility(f.id, parsed.data);
      onClose();
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>Edit facility details</DialogTitle>
        <DialogDescription>
          {f.code}. The code stays the same because it is printed on patient numbers.
        </DialogDescription>
      </DialogHeader>
      <FormField id="fd-name" label="Facility name" error={errors.name}>
        <Input id="fd-name" className="h-10" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} aria-invalid={!!errors.name || undefined} />
      </FormField>
      <FormField id="fd-nhfr" label="Health Facility Registry ID" error={errors.nhfrId} optional>
        <Input id="fd-nhfr" className="h-10" value={form.nhfrId} onChange={(e) => setForm({ ...form, nhfrId: e.target.value })} />
      </FormField>
      <FormField id="fd-phone" label="Phone" error={errors.phone}>
        <Input id="fd-phone" className="h-10" inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} aria-invalid={!!errors.phone || undefined} />
      </FormField>
      {errors.form && (
        <p role="alert" className="text-sm text-destructive">
          {errors.form}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Save</Button>
      </DialogFooter>
    </form>
  );
}

/** Add one of the standard departments the facility does not have yet. */
export function DepartmentDialog({ row, onClose }: { row: FacilityDeskRow | null; onClose: () => void }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const have = new Set(row?.departments.map((d) => d.code.toLowerCase()));
  const missing = STANDARD_DEPARTMENTS.filter((d) => !have.has(d.code));
  const close = () => {
    setCode("");
    setError("");
    onClose();
  };

  return (
    <Dialog open={!!row} onOpenChange={(o) => !o && close()}>
      <DialogContent className="rounded-2xl sm:max-w-md">
        {row && (
          <form
            noValidate
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!code) return setError("Choose a department");
              try {
                addDepartment(row.facility.id, code);
                close();
              } catch (err) {
                setError((err as Error).message);
              }
            }}
          >
            <DialogHeader>
              <DialogTitle>Add a department</DialogTitle>
              <DialogDescription>{row.facility.name}</DialogDescription>
            </DialogHeader>
            {missing.length === 0 ? (
              <p className="text-sm text-muted-foreground">This facility already has every standard department.</p>
            ) : (
              <FormField id="dp-code" label="Department" error={error}>
                <ChoiceSelect id="dp-code" value={code} onChange={setCode} placeholder="Choose a department" invalid={!!error} options={missing.map((d) => ({ value: d.code, label: d.name }))} />
              </FormField>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={close}>
                Cancel
              </Button>
              <Button type="submit" disabled={missing.length === 0}>
                Add department
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
