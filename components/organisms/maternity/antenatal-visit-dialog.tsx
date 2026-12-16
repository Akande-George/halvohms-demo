"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import { antenatalVisitSchema, PRESENTATIONS, PROTEINURIA, recordAntenatalVisit, type AntenatalVisitInput, type RiskScore } from "@/lib/data";
import { RiskBadge } from "@/components/atoms/risk-badge";
import { PERMANENT_NOTE, SummaryList, useConfirm } from "@/components/molecules/confirm-provider";
import { CheckRow } from "@/components/molecules/check-row";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { RichTextEditor } from "@/components/ui/rich-text-editor";

const PRESENTATION_LABEL: Record<(typeof PRESENTATIONS)[number], string> = { cephalic: "Head down (cephalic)", breech: "Breech", transverse: "Lying across (transverse)", "not-sure": "Not sure yet" };

/** Record today's antenatal check. Shows the new risk level once saved. */
export function AntenatalVisitDialog({ open, onClose, pregnancyId, gestation, name }: { open: boolean; onClose: () => void; pregnancyId: string; gestation: string; name: string }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto rounded-2xl sm:max-w-xl">{open && <VisitForm onClose={onClose} pregnancyId={pregnancyId} gestation={gestation} name={name} />}</DialogContent>
    </Dialog>
  );
}

type NumberKey = "systolic" | "diastolic" | "weightKg" | "fundalHeightCm" | "fetalHeartRate" | "haemoglobin";

function VisitForm({ onClose, pregnancyId, gestation, name }: { onClose: () => void; pregnancyId: string; gestation: string; name: string }) {
  const confirm = useConfirm();
  const [values, setValues] = useState<Record<NumberKey, string>>({ systolic: "", diastolic: "", weightKg: "", fundalHeightCm: "", fetalHeartRate: "", haemoglobin: "" });
  const [proteinuria, setProteinuria] = useState("nil");
  const [presentation, setPresentation] = useState("");
  const [flags, setFlags] = useState({ oedema: false, vaginalBleeding: false, reducedFetalMovements: false });
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState<RiskScore | null>(null);
  const num = (key: NumberKey) => ({
    id: `av-${key}`,
    inputMode: "decimal" as const,
    value: values[key],
    onChange: (e: ChangeEvent<HTMLInputElement>) => setValues((v) => ({ ...v, [key]: e.target.value })),
    "aria-invalid": !!errors[key] || undefined,
  });

  async function submit(event: FormEvent) {
    event.preventDefault();
    const input = { ...values, proteinuria, presentation: presentation || undefined, ...flags, note } as AntenatalVisitInput;
    const parsed = antenatalVisitSchema.safeParse(input);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      return setErrors(next);
    }
    const ok = await confirm({
      title: "Save this antenatal visit?",
      description: `${PERMANENT_NOTE} Blood pressure and weight also go on her vital signs.`,
      confirmLabel: "Save visit",
      kind: "permanent",
      details: <SummaryList rows={[["Patient", name], ["Gestation", gestation], ["Blood pressure", `${values.systolic}/${values.diastolic}`], ["Urine protein", proteinuria]]} />,
    });
    if (!ok) return;
    try {
      setSaved(recordAntenatalVisit(pregnancyId, input).risk);
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  if (saved) {
    return (
      <div className="space-y-4">
        <DialogHeader>
          <DialogTitle>Visit saved</DialogTitle>
          <DialogDescription>Her risk score has been worked out again with today&apos;s findings.</DialogDescription>
        </DialogHeader>
        <div className="space-y-2 rounded-xl border p-4">
          <RiskBadge level={saved.level} score={saved.score} />
          {saved.factors.length > 0 && (
            <ul className="list-disc space-y-0.5 pl-5 text-sm">
              {saved.factors.map((f) => (
                <li key={f.label}>{f.label}</li>
              ))}
            </ul>
          )}
          <p className="text-sm text-muted-foreground">{saved.advice}</p>
        </div>
        <DialogFooter>
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>Antenatal visit</DialogTitle>
        <DialogDescription>
          {name}, {gestation}. Leave a box empty if it was not measured.
        </DialogDescription>
      </DialogHeader>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <FormField id="av-systolic" label="BP systolic" error={errors.systolic}>
          <Input {...num("systolic")} />
        </FormField>
        <FormField id="av-diastolic" label="BP diastolic" error={errors.diastolic}>
          <Input {...num("diastolic")} />
        </FormField>
        <FormField id="av-weightKg" label="Weight (kg)" optional error={errors.weightKg}>
          <Input {...num("weightKg")} />
        </FormField>
        <FormField id="av-fundalHeightCm" label="Fundal height (cm)" optional error={errors.fundalHeightCm}>
          <Input {...num("fundalHeightCm")} />
        </FormField>
        <FormField id="av-fetalHeartRate" label="Fetal heart (/min)" optional error={errors.fetalHeartRate}>
          <Input {...num("fetalHeartRate")} />
        </FormField>
        <FormField id="av-haemoglobin" label="Hb (g/dL)" optional error={errors.haemoglobin}>
          <Input {...num("haemoglobin")} />
        </FormField>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="av-protein" label="Urine protein (dipstick)" error={errors.proteinuria}>
          <ChoiceSelect id="av-protein" value={proteinuria} onChange={setProteinuria} options={PROTEINURIA.map((p) => ({ value: p, label: p === "nil" ? "Nil" : p === "trace" ? "Trace" : p }))} />
        </FormField>
        <FormField id="av-presentation" label="Presentation" optional>
          <ChoiceSelect id="av-presentation" value={presentation} onChange={setPresentation} options={PRESENTATIONS.map((p) => ({ value: p, label: PRESENTATION_LABEL[p] }))} />
        </FormField>
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        <CheckRow id="av-oedema" label="Swelling (oedema)" checked={flags.oedema} onChange={(v) => setFlags((f) => ({ ...f, oedema: v }))} />
        <CheckRow id="av-bleeding" label="Vaginal bleeding" checked={flags.vaginalBleeding} onChange={(v) => setFlags((f) => ({ ...f, vaginalBleeding: v }))} />
        <CheckRow id="av-movements" label="Baby moving less" checked={flags.reducedFetalMovements} onChange={(v) => setFlags((f) => ({ ...f, reducedFetalMovements: v }))} />
      </div>
      <FormField id="av-note" label="Note" optional>
        <RichTextEditor id="av-note" rows={2} value={note} onValueChange={(v) => setNote(v)} placeholder="For example: Counselled on danger signs. IPTp dose 2 given." />
      </FormField>
      {errors.form && (
        <p role="alert" className="text-sm font-medium text-destructive-foreground">
          {errors.form}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Save visit</Button>
      </DialogFooter>
    </form>
  );
}
