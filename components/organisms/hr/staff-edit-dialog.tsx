"use client";

import { useState, type FormEvent } from "react";
import { getDepartments, staffProfileSchema, updateStaffProfile } from "@/lib/data";
import { requiresTwoFactor } from "@/lib/permissions";
import type { Practitioner } from "@/lib/types";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

/** HR edits a staff member's job title, department and contact details. */
export function StaffEditDialog({ staff, open, onClose }: { staff: Practitioner; open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl sm:max-w-lg">{open && <EditForm staff={staff} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function EditForm({ staff, onClose }: { staff: Practitioner; onClose: () => void }) {
  const [title, setTitle] = useState(staff.title);
  const [phone, setPhone] = useState(staff.phone);
  const [email, setEmail] = useState(staff.email);
  const [departmentId, setDepartment] = useState(staff.departmentId ?? "");
  const [twoFactorEnabled, setTwoFactor] = useState(staff.twoFactorEnabled);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const departments = staff.facilityIds.flatMap(getDepartments);
  const clinician = requiresTwoFactor(staff.role);

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = staffProfileSchema.safeParse({ title, phone, email, departmentId: departmentId || undefined, twoFactorEnabled });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      return setErrors(next);
    }
    try {
      updateStaffProfile(staff.id, parsed.data);
      onClose();
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>Edit staff details</DialogTitle>
        <DialogDescription>Changes are saved to the staff record and the audit log.</DialogDescription>
      </DialogHeader>
      <FormField id="sp-title" label="Job title" error={errors.title}>
        <Input id="sp-title" className="h-10" value={title} onChange={(e) => setTitle(e.target.value)} aria-invalid={!!errors.title || undefined} />
      </FormField>
      <FormField id="sp-dept" label="Department" optional>
        <ChoiceSelect id="sp-dept" value={departmentId || "none"} onChange={(v) => setDepartment(v === "none" ? "" : v)} options={[{ value: "none", label: "No department" }, ...departments.map((d) => ({ value: d.id, label: d.name }))]} />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="sp-phone" label="Phone" error={errors.phone}>
          <Input id="sp-phone" type="tel" className="h-10" value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={!!errors.phone || undefined} />
        </FormField>
        <FormField id="sp-email" label="Work email" error={errors.email}>
          <Input id="sp-email" type="email" className="h-10" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!errors.email || undefined} />
        </FormField>
      </div>
      <div className="flex items-start gap-3 rounded-lg border p-3">
        <Switch id="sp-2fa" checked={twoFactorEnabled} onCheckedChange={setTwoFactor} disabled={clinician && twoFactorEnabled} />
        <div>
          <Label htmlFor="sp-2fa">Two-factor sign-in</Label>
          <p className="text-xs text-muted-foreground">{clinician ? "Required for clinical staff, because they open patient records." : "A code from their phone as well as the password."}</p>
        </div>
      </div>
      {errors.form && (
        <p role="alert" className="text-sm text-destructive">
          {errors.form}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Save changes</Button>
      </DialogFooter>
    </form>
  );
}
