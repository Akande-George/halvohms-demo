"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Plus, X } from "lucide-react";
import { DELIVERY_MODE_LABEL, DELIVERY_MODES, deliverySchema, PERINEUM, recordDelivery, type DeliveryInput, type DeliveryResult } from "@/lib/data";
import { PERMANENT_NOTE, SummaryList, useConfirm } from "@/components/molecules/confirm-provider";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { RichTextEditor } from "@/components/ui/rich-text-editor";

const PERINEUM_LABEL: Record<(typeof PERINEUM)[number], string> = {
  intact: "Intact",
  "first-degree-tear": "First-degree tear",
  "second-degree-tear": "Second-degree tear",
  episiotomy: "Episiotomy",
  "not-applicable": "Not applicable (caesarean)",
};

interface BabyForm {
  sex: string;
  weightGrams: string;
  apgar1: string;
  apgar5: string;
  outcome: "live-birth" | "stillbirth";
}
const NEW_BABY: BabyForm = { sex: "", weightGrams: "", apgar1: "", apgar5: "", outcome: "live-birth" };

/** Record the birth. Live babies get their own patient record straight away. */
export function DeliveryDialog({ labourId, onClose, name }: { labourId: string | null; onClose: () => void; name: string }) {
  return (
    <Dialog open={!!labourId} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto rounded-2xl sm:max-w-2xl">{labourId && <DeliveryForm labourId={labourId} onClose={onClose} name={name} />}</DialogContent>
    </Dialog>
  );
}

function DeliveryForm({ labourId, onClose, name }: { labourId: string; onClose: () => void; name: string }) {
  const confirm = useConfirm();
  const [mode, setMode] = useState("spontaneous-vaginal");
  const [bloodLossMl, setBloodLoss] = useState("");
  const [perineum, setPerineum] = useState("intact");
  const [babies, setBabies] = useState<BabyForm[]>([{ ...NEW_BABY }]);
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [result, setResult] = useState<DeliveryResult | null>(null);
  const setBaby = (i: number, patch: Partial<BabyForm>) => setBabies((all) => all.map((b, j) => (j === i ? { ...b, ...patch } : b)));
  const err = (i: number, key: string) => errors[`babies.${i}.${key}`];

  async function submit(event: FormEvent) {
    event.preventDefault();
    const input = { mode, bloodLossMl, perineum, babies, note } as DeliveryInput;
    const parsed = deliverySchema.safeParse(input);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      // Baby errors are keyed like "babies.0.weightGrams"
      for (const issue of parsed.error.issues) next[issue.path.join(".")] ??= issue.message;
      return setErrors(next);
    }
    const live = babies.filter((b) => b.outcome === "live-birth").length;
    const ok = await confirm({
      title: "Record this birth?",
      description: `${PERMANENT_NOTE}${live ? ` ${live === 1 ? "The baby is" : `All ${live} babies are`} registered as new patients.` : ""}${mode === "caesarean" ? "" : " The delivery fee goes on her bill."}`,
      confirmLabel: "Record birth",
      kind: "permanent",
      details: <SummaryList rows={[["Mother", name], ["Mode", DELIVERY_MODE_LABEL[mode as keyof typeof DELIVERY_MODE_LABEL]], ["Babies", babies.map((b) => `${b.sex === "female" ? "girl" : "boy"} ${b.weightGrams} g`).join(", ")], ["Blood loss", `${bloodLossMl} mL`]]} />,
    });
    if (!ok) return;
    try {
      setResult(recordDelivery(labourId, input));
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  if (result) {
    return (
      <div className="space-y-4">
        <DialogHeader>
          <DialogTitle>Birth recorded</DialogTitle>
          <DialogDescription>Each baby now has a record, with BCG, OPV 0 and hepatitis B due today.</DialogDescription>
        </DialogHeader>
        {result.haemorrhage && (
          <Alert className="border-destructive/25 bg-destructive-tint text-destructive-foreground">
            <AlertDescription className="text-destructive-foreground">This blood loss counts as a postpartum haemorrhage. Follow the PPH protocol and watch her closely.</AlertDescription>
          </Alert>
        )}
        <ul className="space-y-2">
          {result.babies.map((b) => (
            <li key={b.id} className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm">
              <span className="font-medium">{`${b.name.given} ${b.name.family}`}</span>
              <Button size="sm" variant="outline" asChild>
                <Link href={`/patients/${b.id}?tab=immunisations`}>Open record</Link>
              </Button>
            </li>
          ))}
        </ul>
        <DialogFooter>
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>Record the birth</DialogTitle>
        <DialogDescription>{name}. A caesarean section is billed through theatre, so no delivery fee is added for it here.</DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 sm:grid-cols-3">
        <FormField id="dl-mode" label="Mode of delivery">
          <ChoiceSelect
            id="dl-mode"
            value={mode}
            onChange={(v) => {
              setMode(v);
              setPerineum(v === "caesarean" ? "not-applicable" : "intact");
            }}
            options={DELIVERY_MODES.map((m) => ({ value: m, label: DELIVERY_MODE_LABEL[m] }))}
          />
        </FormField>
        <FormField id="dl-loss" label="Blood loss (mL)" error={errors.bloodLossMl}>
          <Input id="dl-loss" inputMode="numeric" value={bloodLossMl} onChange={(e) => setBloodLoss(e.target.value)} aria-invalid={!!errors.bloodLossMl || undefined} />
        </FormField>
        <FormField id="dl-perineum" label="Perineum">
          <ChoiceSelect id="dl-perineum" value={perineum} onChange={setPerineum} options={PERINEUM.map((p) => ({ value: p, label: PERINEUM_LABEL[p] }))} />
        </FormField>
      </div>

      {babies.map((b, i) => (
        <fieldset key={i} className="relative rounded-xl border p-4">
          {/* The legend must come first in a fieldset, so "Remove" sits in the corner */}
          <legend className="px-1 text-sm font-medium">{babies.length > 1 ? `Baby ${i + 1}` : "Baby"}</legend>
          {babies.length > 1 && (
            <Button type="button" variant="ghost" size="sm" className="absolute top-1 right-2" onClick={() => setBabies((all) => all.filter((_, j) => j !== i))}>
              <X aria-hidden /> Remove baby {i + 1}
            </Button>
          )}
          <div className="mt-2 grid grid-cols-2 gap-4 sm:grid-cols-5">
            <FormField id={`dl-sex-${i}`} label="Sex" error={err(i, "sex")}>
              <ChoiceSelect id={`dl-sex-${i}`} value={b.sex} onChange={(v) => setBaby(i, { sex: v })} options={[{ value: "female", label: "Girl" }, { value: "male", label: "Boy" }]} invalid={!!err(i, "sex")} />
            </FormField>
            <FormField id={`dl-weight-${i}`} label="Weight (g)" error={err(i, "weightGrams")}>
              <Input id={`dl-weight-${i}`} inputMode="numeric" value={b.weightGrams} onChange={(e) => setBaby(i, { weightGrams: e.target.value })} aria-invalid={!!err(i, "weightGrams") || undefined} />
            </FormField>
            <FormField id={`dl-a1-${i}`} label="Apgar 1 min" error={err(i, "apgar1")}>
              <Input id={`dl-a1-${i}`} inputMode="numeric" value={b.apgar1} onChange={(e) => setBaby(i, { apgar1: e.target.value })} aria-invalid={!!err(i, "apgar1") || undefined} />
            </FormField>
            <FormField id={`dl-a5-${i}`} label="Apgar 5 min" error={err(i, "apgar5")}>
              <Input id={`dl-a5-${i}`} inputMode="numeric" value={b.apgar5} onChange={(e) => setBaby(i, { apgar5: e.target.value })} aria-invalid={!!err(i, "apgar5") || undefined} />
            </FormField>
            <FormField id={`dl-outcome-${i}`} label="Outcome">
              <ChoiceSelect id={`dl-outcome-${i}`} value={b.outcome} onChange={(v) => setBaby(i, { outcome: v as BabyForm["outcome"] })} options={[{ value: "live-birth", label: "Live birth" }, { value: "stillbirth", label: "Stillbirth" }]} />
            </FormField>
          </div>
        </fieldset>
      ))}
      {babies.length < 4 && (
        <Button type="button" variant="outline" size="sm" onClick={() => setBabies((all) => [...all, { ...NEW_BABY }])}>
          <Plus aria-hidden /> Add another baby (twins)
        </Button>
      )}
      <FormField id="dl-note" label="Note" optional>
        <RichTextEditor id="dl-note" rows={2} value={note} onValueChange={(v) => setNote(v)} placeholder="For example: Active management of third stage. Placenta complete." />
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
        <Button type="submit">Record birth</Button>
      </DialogFooter>
    </form>
  );
}
