"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { bookPregnancy, bookPregnancySchema, type BookPregnancyInput } from "@/lib/data";
import { eddFromLmp, formatGestation } from "@/lib/utils/pregnancy";
import { formatDate, lagosDate } from "@/lib/utils/time";
import { PERMANENT_NOTE, SummaryList, useConfirm } from "@/components/molecules/confirm-provider";
import { CheckRow } from "@/components/molecules/check-row";
import { FormField } from "@/components/molecules/form-field";
import { PatientPicker, type PickedPatient } from "@/components/organisms/patients/patient-picker";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

type HistoryKey = "previousCaesarean" | "previousStillbirthOrLoss" | "previousPostpartumHaemorrhage" | "multiplePregnancy" | "diabetes" | "chronicHypertension" | "hivPositive" | "sickleCellDisease";

const HISTORY: { key: HistoryKey; label: string }[] = [
  { key: "previousCaesarean", label: "Previous caesarean section" },
  { key: "previousStillbirthOrLoss", label: "Previous stillbirth or newborn death" },
  { key: "previousPostpartumHaemorrhage", label: "Bled heavily after a previous birth" },
  { key: "multiplePregnancy", label: "Twins or more this time" },
  { key: "diabetes", label: "Diabetes" },
  { key: "chronicHypertension", label: "High blood pressure before pregnancy" },
  { key: "hivPositive", label: "HIV positive" },
  { key: "sickleCellDisease", label: "Sickle cell disease" },
];

/** Book a woman into antenatal care. Opens her pregnancy page afterwards. */
export function BookPregnancyDialog({ open, onClose, patient }: { open: boolean; onClose: () => void; patient?: PickedPatient }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto rounded-2xl sm:max-w-xl">{open && <BookForm onClose={onClose} preset={patient} />}</DialogContent>
    </Dialog>
  );
}

function BookForm({ onClose, preset }: { onClose: () => void; preset?: PickedPatient }) {
  const router = useRouter();
  const confirm = useConfirm();
  const [patient, setPatient] = useState<PickedPatient | null>(preset ?? null);
  const [form, setForm] = useState({ lmp: "", gravida: "", parity: "", heightCm: "" });
  const [history, setHistory] = useState<Record<HistoryKey, boolean>>(() => Object.fromEntries(HISTORY.map((h) => [h.key, false])) as Record<HistoryKey, boolean>);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (key: keyof typeof form) => (e: ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const validLmp = /^\d{4}-\d{2}-\d{2}$/.test(form.lmp) && form.lmp <= lagosDate();

  async function submit(event: FormEvent) {
    event.preventDefault();
    const input: BookPregnancyInput = { ...form, ...history };
    const parsed = bookPregnancySchema.safeParse(input);
    const next: Record<string, string> = {};
    if (!patient) next.patient = "Choose the patient";
    if (!parsed.success) for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
    if (Object.keys(next).length) return setErrors(next);
    const ok = await confirm({
      title: "Book this pregnancy?",
      description: PERMANENT_NOTE,
      confirmLabel: "Book pregnancy",
      kind: "permanent",
      details: <SummaryList rows={[["Patient", patient!.name], ["Gestation today", formatGestation(form.lmp)], ["Expected delivery", formatDate(eddFromLmp(form.lmp))], ["Gravida and parity", `G${form.gravida} P${form.parity}`]]} />,
    });
    if (!ok) return;
    try {
      const pregnancy = bookPregnancy(patient!.id, input);
      onClose();
      router.push(`/maternity/${pregnancy.id}`);
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>Book a pregnancy</DialogTitle>
        <DialogDescription>The expected delivery date and gestation are worked out from her last menstrual period (LMP).</DialogDescription>
      </DialogHeader>
      {!preset && (
        <FormField id="bp-patient" label="Patient" error={errors.patient} hint="Register her on the Patients page first if she is new.">
          <PatientPicker value={patient} onChange={setPatient} invalid={!!errors.patient} />
        </FormField>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="bp-lmp" label="First day of last period (LMP)" error={errors.lmp} hint={validLmp ? `${formatGestation(form.lmp)} today · due ${formatDate(eddFromLmp(form.lmp))}` : undefined}>
          <Input id="bp-lmp" type="date" max={lagosDate()} value={form.lmp} onChange={set("lmp")} aria-invalid={!!errors.lmp || undefined} />
        </FormField>
        <FormField id="bp-height" label="Height (cm)" optional error={errors.heightCm}>
          <Input id="bp-height" inputMode="numeric" value={form.heightCm} onChange={set("heightCm")} aria-invalid={!!errors.heightCm || undefined} />
        </FormField>
        <FormField id="bp-gravida" label="Gravida" hint="Pregnancies, including this one" error={errors.gravida}>
          <Input id="bp-gravida" inputMode="numeric" value={form.gravida} onChange={set("gravida")} aria-invalid={!!errors.gravida || undefined} />
        </FormField>
        <FormField id="bp-parity" label="Parity" hint="Births after 28 weeks before this one" error={errors.parity}>
          <Input id="bp-parity" inputMode="numeric" value={form.parity} onChange={set("parity")} aria-invalid={!!errors.parity || undefined} />
        </FormField>
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">History and conditions</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {HISTORY.map((h) => (
            <CheckRow key={h.key} id={`bp-${h.key}`} label={h.label} checked={history[h.key]} onChange={(v) => setHistory((cur) => ({ ...cur, [h.key]: v }))} />
          ))}
        </div>
      </fieldset>
      {errors.form && (
        <p role="alert" className="text-sm font-medium text-destructive-foreground">
          {errors.form}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Book pregnancy</Button>
      </DialogFooter>
    </form>
  );
}
