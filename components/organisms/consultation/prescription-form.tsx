"use client";

import { SummaryList, useConfirm } from "@/components/molecules/confirm-provider";
import { useState, type FormEvent } from "react";
import { ShieldAlert } from "lucide-react";
import { checkPrescriptionWarnings, drugLabel, findDrug, getFormularyStatus, prescribe, prescriptionSchema } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import { formatNairaWhole } from "@/lib/utils/money";
import { CodeChip } from "@/components/atoms/code-chip";
import { StatusBadge } from "@/components/atoms/status-badge";
import { FormField } from "@/components/molecules/form-field";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

/** Common frequencies, offered as suggestions (the box still accepts anything). */
const FREQUENCIES = ["OD (once daily)", "BD (twice daily)", "TDS (three times daily)", "QDS (four times daily)", "Nocte (at night)", "Stat (once, now)", "PRN (when needed)", "Weekly"];

/**
 * Prescribe one drug. Before saving, the patient's allergies and current
 * medicines are checked. Each warning needs a reason to go ahead; the
 * reasons are saved with the prescription and in the audit log.
 */
export function PrescriptionForm({ encounterId, patientId, facilityId, drugId, onDone }: { encounterId: string; patientId: string; facilityId: string; drugId: string; onDone: () => void }) {
  const drug = findDrug(drugId)!;
  // Formulary: is it kept here, in stock, and does the patient's scheme pay for it? Information only, it never blocks.
  const { data: formulary } = useData(() => getFormularyStatus(patientId, drugId, facilityId), [patientId, drugId, facilityId]);
  const { data: warnings = [] } = useData(() => checkPrescriptionWarnings(patientId, drugId), [patientId, drugId]);
  const [dose, setDose] = useState("");
  const [frequency, setFrequency] = useState(drug.defaultFrequency);
  const [days, setDays] = useState("5");
  const [quantity, setQuantity] = useState("1");
  const [instructions, setInstructions] = useState("");
  const [reasons, setReasons] = useState<Record<number, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const confirm = useConfirm();
  const allergy = warnings.some((w) => w.kind === "allergy");

  async function submit(event: FormEvent) {
    event.preventDefault();
    const result = prescriptionSchema.safeParse({
      drugId,
      dose,
      frequency,
      durationDays: Number(days),
      quantity: Number(quantity),
      instructions: instructions.trim() || undefined,
      overrides: warnings.map((w, i) => ({ warning: w.message, reason: reasons[i] ?? "" })),
    });
    if (!result.success) {
      const next: Record<string, string> = {};
      for (const issue of result.error.issues) {
        const [field, index] = issue.path;
        if (field === "overrides") next[`reason-${String(index)}`] = "Give a reason to go ahead";
        else if (field === "durationDays") next.days = "Whole days, 1 to 365";
        else if (field === "quantity") next.quantity = "A whole number of at least 1";
        else next[String(field)] = issue.message;
      }
      setErrors(next);
      return;
    }
    const ok = await confirm({
      title: "Send this prescription to pharmacy?",
      description: "Pharmacy sees it straight away. You can cancel it until it is dispensed, and the cancellation is logged.",
      confirmLabel: "Prescribe",
      kind: "permanent",
      details: (
        <SummaryList
          rows={[
            ["Medicine", drugLabel(drug)],
            ["Dose", `${result.data.dose}, ${result.data.frequency}, ${result.data.durationDays} days`],
            ["Quantity", `${result.data.quantity} ${drug.unit}`],
            ["Warnings overridden", warnings.length ? warnings.map((w) => w.message).join("\n") : ""],
          ]}
        />
      ),
    });
    if (!ok) return;
    try {
      prescribe(encounterId, result.data);
      onDone();
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4 rounded-xl border bg-muted/40 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold">{drugLabel(drug)}</span>
        <CodeChip>{drug.atcCode}</CodeChip>
        <span className="text-xs text-muted-foreground">
          {drug.route} · {formatNairaWhole(drug.priceKobo)} per {drug.unit}
          {drug.controlled ? " · controlled drug" : ""}
        </span>
      </div>

      {formulary && (
        <p className="flex flex-wrap gap-1.5 text-xs">
          {!formulary.onFacilityFormulary ? (
            <StatusBadge tone="warn">Not on this facility&rsquo;s formulary: the patient may need to buy it outside</StatusBadge>
          ) : formulary.inStock === 0 ? (
            <StatusBadge tone="warn">Out of stock here</StatusBadge>
          ) : (
            <StatusBadge tone="ok">On the formulary, {formulary.inStock} in stock</StatusBadge>
          )}
          {formulary.payerCode && (formulary.coveredByScheme ? <StatusBadge tone="info">{formulary.payerCode} pays for this drug</StatusBadge> : <StatusBadge tone="warn">Not on the {formulary.payerCode} drug list: the patient pays</StatusBadge>)}
        </p>
      )}

      {warnings.map((w, i) => (
        <Alert key={w.message} variant={w.kind === "allergy" ? "destructive" : "default"} className={w.kind === "allergy" ? "" : "border-warning/40 bg-warning-tint text-warning-foreground"}>
          <ShieldAlert aria-hidden />
          <AlertTitle>{w.kind === "allergy" ? "Allergy warning" : w.kind === "duplicate" ? "Already prescribed" : "Same drug class"}</AlertTitle>
          <AlertDescription className="space-y-2">
            <p>{w.message}</p>
            <FormField id={`override-${i}`} label="Reason to prescribe anyway" error={errors[`reason-${i}`]}>
              <Input
                id={`override-${i}`}
                value={reasons[i] ?? ""}
                onChange={(e) => setReasons((r) => ({ ...r, [i]: e.target.value }))}
                aria-invalid={!!errors[`reason-${i}`] || undefined}
                className="text-foreground"
              />
            </FormField>
          </AlertDescription>
        </Alert>
      ))}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <FormField id="rx-dose" label="Dose" error={errors.dose} hint="e.g. 1 tablet, 500 mg, 10 mL">
          <Input id="rx-dose" value={dose} onChange={(e) => setDose(e.target.value)} aria-invalid={!!errors.dose || undefined} />
        </FormField>
        <FormField id="rx-frequency" label="How often" error={errors.frequency}>
          <Input id="rx-frequency" list="rx-frequencies" value={frequency} onChange={(e) => setFrequency(e.target.value)} aria-invalid={!!errors.frequency || undefined} />
          <datalist id="rx-frequencies">
            {FREQUENCIES.map((f) => (
              <option key={f} value={f} />
            ))}
          </datalist>
        </FormField>
        <FormField id="rx-days" label="For how many days" error={errors.days}>
          <Input id="rx-days" inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value.replace(/\D/g, ""))} aria-invalid={!!errors.days || undefined} />
        </FormField>
        <FormField id="rx-quantity" label={`Quantity (${drug.unit})`} error={errors.quantity}>
          <Input id="rx-quantity" inputMode="numeric" value={quantity} onChange={(e) => setQuantity(e.target.value.replace(/\D/g, ""))} aria-invalid={!!errors.quantity || undefined} />
        </FormField>
      </div>
      <FormField id="rx-instructions" label="Instructions for the patient" optional>
        <Textarea id="rx-instructions" rows={2} value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="e.g. take after food" />
      </FormField>
      {errors.form && <p className="text-sm text-destructive-foreground">{errors.form}</p>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        {/* Solid red when going against an allergy, so it is clearly a deliberate choice */}
        <Button type="submit" className={allergy ? "bg-destructive text-white hover:bg-destructive/90" : undefined}>
          {warnings.length > 0 ? "Prescribe anyway" : "Add to prescription"}
        </Button>
      </div>
    </form>
  );
}
