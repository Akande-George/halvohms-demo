"use client";

import { useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import { createLabTest, labTestSchema, labTestToInput, updateLabTest, type LabTestInput } from "@/lib/data";
import type { LabTest } from "@/lib/types";
import { SummaryList, useConfirm } from "@/components/molecules/confirm-provider";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EMPTY_FIELD, LabFieldEditor, type FieldDraft } from "./lab-field-editor";

const SPECIMENS = ["blood", "serum", "plasma", "urine", "stool", "sputum", "swab"].map((s) => ({ value: s, label: s[0].toUpperCase() + s.slice(1) }));

type Draft = { shortName: string; name: string; loinc: string; specimen: string; priceNaira: string; turnaroundHours: string; pointOfCare: boolean; fields: FieldDraft[] };

const EMPTY: Draft = { shortName: "", name: "", loinc: "", specimen: "blood", priceNaira: "", turnaroundHours: "4", pointOfCare: false, fields: [EMPTY_FIELD] };

/** An existing test as form text, so it can be edited. */
function toDraft(test: LabTest): Draft {
  const input = labTestToInput(test);
  const text = (v: unknown) => (v === undefined || v === null ? "" : String(v));
  return {
    shortName: input.shortName,
    name: text(input.name),
    loinc: text(input.loinc),
    specimen: input.specimen,
    priceNaira: text(input.priceNaira),
    turnaroundHours: text(input.turnaroundHours),
    pointOfCare: input.pointOfCare,
    fields: input.fields.map((f) => ({ name: f.name, resultType: f.resultType, unit: text(f.unit), low: text(f.low), high: text(f.high), criticalLow: text(f.criticalLow), criticalHigh: text(f.criticalHigh), options: text(f.options), normalOption: text(f.normalOption) })),
  };
}

/**
 * Add a test to the lab catalogue, or edit one the hospital added. A test
 * has one result (a pregnancy test) or several (a semen analysis). Ticking
 * "point of care" lets nurses and doctors record it at the bedside.
 * `test` undefined = closed, null = new test.
 */
export function LabTestDialog({ test, onClose }: { test: LabTest | null | undefined; onClose: () => void }) {
  return (
    <Dialog open={test !== undefined} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl sm:max-w-2xl">{test !== undefined && <LabTestForm key={test?.id ?? "new"} test={test} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function LabTestForm({ test, onClose }: { test: LabTest | null; onClose: () => void }) {
  const [draft, setDraft] = useState<Draft>(() => (test ? toDraft(test) : EMPTY));
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const confirm = useConfirm();
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const fieldErrors = (i: number) => Object.fromEntries(Object.entries(errors).filter(([k]) => k.startsWith(`fields.${i}.`)).map(([k, v]) => [k.split(".")[2], v]));

  async function submit(event: FormEvent) {
    event.preventDefault();
    const input: LabTestInput = { ...draft, specimen: draft.specimen as LabTestInput["specimen"], fields: draft.fields.map((f) => ({ ...f, resultType: f.resultType as "numeric" | "coded" })) };
    const parsed = labTestSchema.safeParse(input);
    if (!parsed.success) {
      // Errors keyed by their path, e.g. "fields.1.high"
      const found: Record<string, string> = {};
      for (const issue of parsed.error.issues) found[issue.path.join(".")] ??= issue.message;
      setErrors(found);
      const first = Object.keys(found)[0];
      document.getElementById(first.startsWith("fields.") ? `field-${first.split(".")[1]}-${first.split(".")[2] ?? "name"}` : `test-${first}`)?.focus();
      return;
    }
    setErrors({});
    const ok = await confirm({
      title: test ? "Save changes to this test?" : "Add this test to the catalogue?",
      description: test ? "New orders use the changes. Results already entered keep the ranges they had." : "Doctors can order it straight away, and it is added to every facility's price list.",
      confirmLabel: test ? "Save changes" : "Add test",
      details: (
        <SummaryList
          rows={[
            ["Test", parsed.data.shortName],
            ["Code", parsed.data.loinc ? `LOINC ${parsed.data.loinc}` : test?.loinc ?? "A local code is made"],
            ["Results", parsed.data.fields.map((f) => f.name).join(", ")],
            ["Price", `₦${parsed.data.priceNaira.toLocaleString("en-NG")}`],
            ["Point of care", parsed.data.pointOfCare ? "Yes, can be done at the bedside" : ""],
          ]}
        />
      ),
    });
    if (!ok) return;
    try {
      if (test) updateLabTest(test.id, input);
      else createLabTest(input);
      onClose();
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>{test ? `Edit ${test.shortName}` : "Add a lab test"}</DialogTitle>
        <DialogDescription>Give each result its unit and normal range so abnormal values are flagged automatically.</DialogDescription>
      </DialogHeader>

      <div className="grid gap-3 sm:grid-cols-2">
        <FormField id="test-shortName" label="Test name" error={errors.shortName}>
          <Input id="test-shortName" value={draft.shortName} onChange={(e) => set("shortName", e.target.value)} placeholder="For example: Semen analysis" aria-invalid={!!errors.shortName || undefined} />
        </FormField>
        <FormField id="test-loinc" label="LOINC code" optional hint={test ? "The code cannot change once orders exist" : "Leave empty to use a local code"} error={errors.loinc}>
          <Input id="test-loinc" className="font-mono" value={test ? test.loinc : draft.loinc} disabled={!!test} onChange={(e) => set("loinc", e.target.value)} placeholder="718-7" aria-invalid={!!errors.loinc || undefined} />
        </FormField>
        <FormField id="test-specimen" label="Sample">
          <ChoiceSelect id="test-specimen" value={draft.specimen} onChange={(v) => set("specimen", v)} options={SPECIMENS} />
        </FormField>
        <div className="grid grid-cols-2 gap-3">
          <FormField id="test-priceNaira" label="Price (₦)" error={errors.priceNaira}>
            <Input id="test-priceNaira" inputMode="numeric" value={draft.priceNaira} onChange={(e) => set("priceNaira", e.target.value)} aria-invalid={!!errors.priceNaira || undefined} />
          </FormField>
          <FormField id="test-turnaroundHours" label="Ready in (hours)" error={errors.turnaroundHours}>
            <Input id="test-turnaroundHours" inputMode="numeric" value={draft.turnaroundHours} onChange={(e) => set("turnaroundHours", e.target.value)} aria-invalid={!!errors.turnaroundHours || undefined} />
          </FormField>
        </div>
      </div>

      <div className="flex items-start gap-2 rounded-xl bg-muted/50 p-3">
        <Checkbox id="test-poc" checked={draft.pointOfCare} onCheckedChange={(c) => set("pointOfCare", c === true)} className="mt-0.5" />
        <Label htmlFor="test-poc" className="block font-normal leading-snug">
          <span className="font-medium">Point-of-care test.</span> Nurses and doctors can do it at the bedside and record the result themselves, without sending a sample to the lab.
        </Label>
      </div>

      <div className="space-y-3">
        <h3 className="text-sm font-semibold">Results ({draft.fields.length})</h3>
        {errors.fields && <p className="text-xs font-medium text-destructive-foreground">{errors.fields}</p>}
        {draft.fields.map((field, i) => (
          <LabFieldEditor
            key={i}
            index={i}
            field={field}
            errors={fieldErrors(i)}
            onChange={(next) => set("fields", draft.fields.map((f, j) => (j === i ? next : f)))}
            onRemove={draft.fields.length > 1 ? () => set("fields", draft.fields.filter((_, j) => j !== i)) : undefined}
          />
        ))}
        <Button type="button" variant="outline" size="sm" onClick={() => set("fields", [...draft.fields, EMPTY_FIELD])} disabled={draft.fields.length >= 30}>
          <Plus aria-hidden className="size-4" /> Add another result
        </Button>
      </div>

      {errors.form && (
        <p role="alert" className="text-sm font-medium text-destructive-foreground">
          {errors.form}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">{test ? "Save changes" : "Add test"}</Button>
      </DialogFooter>
    </form>
  );
}
