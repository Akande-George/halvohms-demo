"use client";

import { useState, type FormEvent } from "react";
import { receiveBloodSchema, receiveBloodUnit, type ReceiveBloodInput } from "@/lib/data";
import { BLOOD_COMPONENTS, BLOOD_GROUPS, bloodComponent } from "@/lib/codes/blood";
import type { BloodComponent } from "@/lib/types";
import { lagosDate } from "@/lib/utils/time";
import { SummaryList, useConfirm } from "@/components/molecules/confirm-provider";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

type Draft = { [K in keyof ReceiveBloodInput]-?: string };

const SOURCES = [
  { value: "donation", label: "A donor at this hospital" },
  { value: "supplier", label: "A supplier (e.g. the National Blood Service)" },
];
const DONOR_KINDS = [
  { value: "voluntary", label: "Voluntary donor" },
  { value: "family-replacement", label: "Family replacement donor" },
];

/**
 * Receive a bag into the blood bank. It gets a unit number and an expiry
 * date from its component's shelf life, and waits in quarantine until the
 * infection screen is recorded.
 */
export function ReceiveBloodDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl sm:max-w-lg">{open && <ReceiveForm onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function ReceiveForm({ onClose }: { onClose: () => void }) {
  const [draft, setDraft] = useState<Draft>({ bloodGroup: "", component: "whole-blood", collectedOn: lagosDate(), volumeMl: "450", source: "donation", donorName: "", donorPhone: "", donorKind: "voluntary", supplier: "" });
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const confirm = useConfirm();
  const set = (key: keyof Draft) => (value: string) => {
    setDraft((d) => ({
      ...d,
      [key]: value,
      // A new component brings its usual bag volume
      ...(key === "component" ? { volumeMl: String(bloodComponent(value as BloodComponent).volumeMl) } : {}),
    }));
    setErrors((e) => ({ ...e, [key]: undefined, form: undefined }));
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = receiveBloodSchema.safeParse(draft);
    if (!parsed.success) {
      const found: Record<string, string> = {};
      for (const issue of parsed.error.issues) found[String(issue.path[0])] ??= issue.message;
      setErrors(found);
      document.getElementById(`bb-${Object.keys(found)[0]}`)?.focus();
      return;
    }
    const component = bloodComponent(parsed.data.component);
    const ok = await confirm({
      title: "Receive this unit?",
      description: "It goes into quarantine until the infection screen is recorded.",
      confirmLabel: "Receive unit",
      details: (
        <SummaryList
          rows={[
            ["Unit", `${parsed.data.bloodGroup} ${component.name.toLowerCase()}, ${parsed.data.volumeMl} mL`],
            ["Collected", parsed.data.collectedOn],
            ["Shelf life", `${component.shelfLifeDays} days`],
            ["From", parsed.data.source === "donation" ? `${parsed.data.donorName}` : (parsed.data.supplier ?? "")],
          ]}
        />
      ),
    });
    if (!ok) return;
    try {
      receiveBloodUnit(parsed.data);
      onClose();
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  const text = (key: keyof Draft, label: string, props: { hint?: string; placeholder?: string; inputMode?: "numeric" | "tel"; type?: string } = {}) => (
    <FormField id={`bb-${key}`} label={label} hint={props.hint} error={errors[key]}>
      <Input id={`bb-${key}`} type={props.type} inputMode={props.inputMode} placeholder={props.placeholder} value={draft[key]} onChange={(e) => set(key)(e.target.value)} aria-invalid={!!errors[key] || undefined} />
    </FormField>
  );

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>Receive blood</DialogTitle>
        <DialogDescription>Record a bag from a donor or a supplier. It gets a unit number and an expiry date.</DialogDescription>
      </DialogHeader>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField id="bb-bloodGroup" label="Blood group" error={errors.bloodGroup}>
          <ChoiceSelect id="bb-bloodGroup" value={draft.bloodGroup} invalid={!!errors.bloodGroup} onChange={set("bloodGroup")} options={BLOOD_GROUPS.map((g) => ({ value: g, label: g }))} />
        </FormField>
        <FormField id="bb-component" label="Component" error={errors.component}>
          <ChoiceSelect id="bb-component" value={draft.component} onChange={set("component")} options={BLOOD_COMPONENTS.map((c) => ({ value: c.id, label: c.name }))} />
        </FormField>
        {text("collectedOn", "Collected on", { type: "date" })}
        {text("volumeMl", "Volume (mL)", { inputMode: "numeric" })}
      </div>
      <FormField id="bb-source" label="Where it came from">
        <ChoiceSelect id="bb-source" value={draft.source} onChange={set("source")} options={SOURCES} />
      </FormField>
      {draft.source === "donation" ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {text("donorName", "Donor's name")}
          {text("donorPhone", "Donor's phone", { inputMode: "tel", placeholder: "0803 123 4567" })}
          <FormField id="bb-donorKind" label="Type of donor" className="sm:col-span-2">
            <ChoiceSelect id="bb-donorKind" value={draft.donorKind} onChange={set("donorKind")} options={DONOR_KINDS} />
          </FormField>
        </div>
      ) : (
        text("supplier", "Supplier", { placeholder: "National Blood Service Commission, Ilorin centre" })
      )}
      {errors.form && (
        <p role="alert" className="text-sm font-medium text-destructive-foreground">
          {errors.form}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Receive unit</Button>
      </DialogFooter>
    </form>
  );
}
