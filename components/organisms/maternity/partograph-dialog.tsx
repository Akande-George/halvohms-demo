"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import { addPartographEntry, LIQUOR, partographSchema, startLabour, type PartographInput } from "@/lib/data";
import { PERMANENT_NOTE, SummaryList, useConfirm } from "@/components/molecules/confirm-provider";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

const LIQUOR_LABEL: Record<(typeof LIQUOR)[number], string> = { intact: "Membranes intact", clear: "Clear", meconium: "Meconium-stained", "blood-stained": "Blood-stained" };

export type PartographMode = { kind: "start"; pregnancyId: string } | { kind: "check"; labourId: string };

/** The first examination on admission in labour, or a later partograph check. */
export function PartographDialog({ mode, onClose, name }: { mode: PartographMode | null; onClose: () => void; name: string }) {
  return (
    <Dialog open={!!mode} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto rounded-2xl sm:max-w-lg">{mode && <CheckForm mode={mode} onClose={onClose} name={name} />}</DialogContent>
    </Dialog>
  );
}

type FieldKey = "dilatationCm" | "fetalHeartRate" | "contractionsPer10Min" | "systolic" | "diastolic";

function CheckForm({ mode, onClose, name }: { mode: PartographMode; onClose: () => void; name: string }) {
  const confirm = useConfirm();
  const [values, setValues] = useState<Record<FieldKey, string>>({ dilatationCm: "", fetalHeartRate: "", contractionsPer10Min: "", systolic: "", diastolic: "" });
  const [liquor, setLiquor] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const starting = mode.kind === "start";
  const field = (key: FieldKey) => ({
    id: `pg-${key}`,
    inputMode: "numeric" as const,
    value: values[key],
    onChange: (e: ChangeEvent<HTMLInputElement>) => setValues((v) => ({ ...v, [key]: e.target.value })),
    "aria-invalid": !!errors[key] || undefined,
  });

  async function submit(event: FormEvent) {
    event.preventDefault();
    const input = { ...values, liquor: liquor || undefined } as PartographInput;
    const parsed = partographSchema.safeParse(input);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      return setErrors(next);
    }
    const ok = await confirm({
      title: starting ? "Admit her in labour?" : "Save this check?",
      description: starting ? "Her pregnancy moves to the labour ward and the partograph starts." : PERMANENT_NOTE,
      confirmLabel: starting ? "Start labour" : "Save check",
      kind: "permanent",
      details: <SummaryList rows={[["Patient", name], ["Cervix", `${values.dilatationCm} cm`], ["Fetal heart", `${values.fetalHeartRate}/min`]]} />,
    });
    if (!ok) return;
    try {
      if (mode.kind === "start") startLabour(mode.pregnancyId, input);
      else addPartographEntry(mode.labourId, input);
      onClose();
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>{starting ? "Start labour" : "Partograph check"}</DialogTitle>
        <DialogDescription>{starting ? `Record the examination on admission for ${name}. Active labour starts at 4 cm.` : `${name}. Check every 4 hours in active labour, more often if behind the alert line.`}</DialogDescription>
      </DialogHeader>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <FormField id="pg-dilatationCm" label="Cervix (cm)" error={errors.dilatationCm}>
          <Input {...field("dilatationCm")} />
        </FormField>
        <FormField id="pg-fetalHeartRate" label="Fetal heart (/min)" error={errors.fetalHeartRate}>
          <Input {...field("fetalHeartRate")} />
        </FormField>
        <FormField id="pg-contractionsPer10Min" label="Contractions in 10 min" error={errors.contractionsPer10Min}>
          <Input {...field("contractionsPer10Min")} />
        </FormField>
        <FormField id="pg-systolic" label="BP systolic" optional error={errors.systolic}>
          <Input {...field("systolic")} />
        </FormField>
        <FormField id="pg-diastolic" label="BP diastolic" optional error={errors.diastolic}>
          <Input {...field("diastolic")} />
        </FormField>
        <FormField id="pg-liquor" label="Liquor" optional>
          <ChoiceSelect id="pg-liquor" value={liquor} onChange={setLiquor} options={LIQUOR.map((l) => ({ value: l, label: LIQUOR_LABEL[l] }))} />
        </FormField>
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
        <Button type="submit">{starting ? "Start labour" : "Save check"}</Button>
      </DialogFooter>
    </form>
  );
}
