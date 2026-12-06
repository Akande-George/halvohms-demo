"use client";

import { useState, type FormEvent } from "react";
import { createFacility, createFacilitySchema, STANDARD_DEPARTMENTS, STARTER_DEPARTMENTS, suggestFacilityCode, type FacilityDesk } from "@/lib/data";
import { NIGERIAN_STATES } from "@/lib/codes/nigeria";
import type { Facility } from "@/lib/types";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { FormSection } from "@/components/molecules/form-section";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FACILITY_TYPE, LEVEL } from "./labels";

type NewType = Exclude<Facility["type"], "main-hospital">;
const TYPES: NewType[] = ["sub-hospital", "clinic", "laboratory", "diagnostic-centre"];
const starter = (type: NewType) => STARTER_DEPARTMENTS[type === "sub-hospital" || type === "clinic" ? type : "other"];

/** Add a sub hospital, clinic, lab or diagnostic centre under a hospital in the group. */
export function FacilityDialog({ open, desk, onClose, onCreated }: { open: boolean; desk: FacilityDesk; onClose: () => void; onCreated: (f: Facility) => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl sm:max-w-2xl">{open && <FacilityForm desk={desk} onClose={onClose} onCreated={onCreated} />}</DialogContent>
    </Dialog>
  );
}

function FacilityForm({ desk, onClose, onCreated }: { desk: FacilityDesk; onClose: () => void; onCreated: (f: Facility) => void }) {
  const [type, setType] = useState<NewType>("sub-hospital");
  const [form, setForm] = useState({ name: "", parentFacilityId: desk.parents[0]?.id ?? "", level: "secondary", addressLine: "", city: "", lga: "", state: "", phone: "", nhfrId: "", code: "" });
  const [codeTouched, setCodeTouched] = useState(false);
  const [departments, setDepartments] = useState<string[]>(starter("sub-hospital"));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  function chooseType(next: string) {
    const t = next as NewType;
    setType(t);
    setDepartments(starter(t));
    setForm((f) => ({ ...f, level: t === "clinic" ? "primary" : "secondary" }));
  }

  function setCity(city: string) {
    // Suggest a code from the town until the admin types their own
    setForm((f) => ({ ...f, city, code: codeTouched ? f.code : suggestFacilityCode(city) }));
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = createFacilitySchema.safeParse({
      ...form,
      type,
      code: form.code.toUpperCase(),
      lga: form.lga || undefined,
      departments: STANDARD_DEPARTMENTS.filter((d) => departments.includes(d.code)),
    });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      return setErrors(next);
    }
    try {
      onCreated(createFacility(parsed.data));
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <DialogHeader>
        <DialogTitle>Add a facility</DialogTitle>
        <DialogDescription>It joins the group under the hospital you choose and starts with that hospital&apos;s price list.</DialogDescription>
      </DialogHeader>

      <FormSection title="What and where in the group">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField id="fa-name" label="Facility name" error={errors.name}>
            <Input id="fa-name" className="h-10" value={form.name} onChange={(e) => set("name")(e.target.value)} placeholder="For example: Kwara North Clinic, Ilorin" aria-invalid={!!errors.name || undefined} />
          </FormField>
          <FormField id="fa-type" label="Type">
            <ChoiceSelect id="fa-type" value={type} onChange={chooseType} options={TYPES.map((t) => ({ value: t, label: FACILITY_TYPE[t] }))} />
          </FormField>
          <FormField id="fa-parent" label="Sits under" error={errors.parentFacilityId}>
            <ChoiceSelect id="fa-parent" value={form.parentFacilityId} onChange={set("parentFacilityId")} options={desk.parents.map((f) => ({ value: f.id, label: f.name }))} />
          </FormField>
          <FormField id="fa-level" label="Level of care">
            <ChoiceSelect id="fa-level" value={form.level} onChange={set("level")} options={Object.entries(LEVEL).map(([value, label]) => ({ value, label }))} />
          </FormField>
        </div>
      </FormSection>

      <FormSection title="Address and contact">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField id="fa-line" label="Street address" error={errors.addressLine}>
            <Input id="fa-line" className="h-10" value={form.addressLine} onChange={(e) => set("addressLine")(e.target.value)} placeholder="For example: 12 Unity Road" aria-invalid={!!errors.addressLine || undefined} />
          </FormField>
          <FormField id="fa-city" label="Town or city" error={errors.city}>
            <Input id="fa-city" className="h-10" value={form.city} onChange={(e) => setCity(e.target.value)} aria-invalid={!!errors.city || undefined} />
          </FormField>
          <FormField id="fa-lga" label="Local government area" optional>
            <Input id="fa-lga" className="h-10" value={form.lga} onChange={(e) => set("lga")(e.target.value)} />
          </FormField>
          <FormField id="fa-state" label="State" error={errors.state}>
            <ChoiceSelect id="fa-state" value={form.state} onChange={set("state")} placeholder="Choose a state" invalid={!!errors.state} options={NIGERIAN_STATES.map((s) => ({ value: s, label: s }))} />
          </FormField>
          <FormField id="fa-phone" label="Phone" error={errors.phone}>
            <Input id="fa-phone" className="h-10" inputMode="tel" value={form.phone} onChange={(e) => set("phone")(e.target.value)} placeholder="0803 123 4567" aria-invalid={!!errors.phone || undefined} />
          </FormField>
          <FormField id="fa-nhfr" label="Health Facility Registry ID" hint="From the Nigeria Health Facility Registry. Add it later if you do not have it yet." optional>
            <Input id="fa-nhfr" className="h-10" value={form.nhfrId} onChange={(e) => set("nhfrId")(e.target.value)} placeholder="For example: 24/09/1/2/1/0045" />
          </FormField>
          <FormField id="fa-code" label="Facility code" error={errors.code} hint="Used on MRNs and reports">
            <Input
              id="fa-code"
              className="h-10 font-mono uppercase"
              value={form.code}
              onChange={(e) => {
                setCodeTouched(true);
                set("code")(e.target.value.toUpperCase());
              }}
              aria-invalid={!!errors.code || undefined}
            />
          </FormField>
        </div>
      </FormSection>

      <FormSection title="Departments to start with" description="You can add more later.">
        <ul className="grid gap-2 sm:grid-cols-2">
          {STANDARD_DEPARTMENTS.map((d) => (
            <li key={d.code} className="flex items-center gap-2">
              <Checkbox id={`fa-dep-${d.code}`} checked={departments.includes(d.code)} onCheckedChange={(v) => setDepartments((list) => (v === true ? [...list, d.code] : list.filter((c) => c !== d.code)))} />
              <Label htmlFor={`fa-dep-${d.code}`} className="font-normal">
                {d.name}
              </Label>
            </li>
          ))}
        </ul>
      </FormSection>

      {errors.form && (
        <p role="alert" className="text-sm text-destructive">
          {errors.form}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Add facility</Button>
      </DialogFooter>
    </form>
  );
}
