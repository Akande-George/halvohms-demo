"use client";

import { Trash2 } from "lucide-react";
import type { LabFieldInput } from "@/lib/data";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

/** The form keeps every box as text; the schema turns numbers into numbers. */
export type FieldDraft = { [K in keyof LabFieldInput]-?: string };

export const EMPTY_FIELD: FieldDraft = { name: "", resultType: "numeric", unit: "", low: "", high: "", criticalLow: "", criticalHigh: "", options: "", normalOption: "" };

const TYPES = [
  { value: "numeric", label: "A number" },
  { value: "coded", label: "A choice of answers" },
];

/**
 * One result of a test in the catalogue editor: its name, whether it is a
 * number (with unit and normal range) or a choice (with its answers), and
 * the critical limits that force a phone call to the doctor.
 */
export function LabFieldEditor({
  index,
  field,
  errors,
  onChange,
  onRemove,
}: {
  index: number;
  field: FieldDraft;
  /** Error messages keyed by the field's own key, e.g. "high" */
  errors: Record<string, string | undefined>;
  onChange: (next: FieldDraft) => void;
  /** Missing when this is the only result, which cannot be removed */
  onRemove?: () => void;
}) {
  const id = (key: string) => `field-${index}-${key}`;
  const set = (key: keyof FieldDraft) => (value: string) => onChange({ ...field, [key]: value });
  const numberBox = (key: "low" | "high" | "criticalLow" | "criticalHigh", label: string) => (
    <FormField id={id(key)} label={label} optional error={errors[key]}>
      <Input id={id(key)} inputMode="decimal" className="font-mono" value={field[key]} onChange={(e) => set(key)(e.target.value)} aria-invalid={!!errors[key] || undefined} />
    </FormField>
  );

  return (
    <fieldset className="relative space-y-3 rounded-xl border p-3">
      {/* The legend must be the fieldset's first child so screen readers name the group */}
      <legend className="float-left text-sm font-semibold">Result {index + 1}</legend>
      <div className="flex min-h-8 items-center justify-end gap-2">
        {onRemove && (
          <Button type="button" size="sm" variant="ghost" onClick={onRemove} aria-label={`Remove result ${index + 1}${field.name ? `, ${field.name}` : ""}`}>
            <Trash2 aria-hidden className="size-4" /> Remove
          </Button>
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField id={id("name")} label="Name" error={errors.name}>
          <Input id={id("name")} value={field.name} onChange={(e) => set("name")(e.target.value)} placeholder="For example: Haemoglobin" aria-invalid={!!errors.name || undefined} />
        </FormField>
        <FormField id={id("resultType")} label="The result is">
          <ChoiceSelect id={id("resultType")} value={field.resultType} onChange={set("resultType")} options={TYPES} />
        </FormField>
      </div>

      {field.resultType === "numeric" ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <FormField id={id("unit")} label="Unit" optional error={errors.unit}>
            <Input id={id("unit")} value={field.unit} onChange={(e) => set("unit")(e.target.value)} placeholder="g/dL" />
          </FormField>
          {numberBox("low", "Normal from")}
          {numberBox("high", "Normal to")}
          {numberBox("criticalLow", "Critical below")}
          {numberBox("criticalHigh", "Critical above")}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
          <FormField id={id("options")} label="Answers" hint="One per line, or separated by commas" error={errors.options}>
            <Textarea id={id("options")} rows={2} value={field.options} onChange={(e) => set("options")(e.target.value)} placeholder={"Negative, Positive"} aria-invalid={!!errors.options || undefined} />
          </FormField>
          <FormField id={id("normalOption")} label="Normal answer" optional hint="Other answers are flagged" error={errors.normalOption}>
            <Input id={id("normalOption")} value={field.normalOption} onChange={(e) => set("normalOption")(e.target.value)} placeholder="Negative" aria-invalid={!!errors.normalOption || undefined} />
          </FormField>
        </div>
      )}
    </fieldset>
  );
}
