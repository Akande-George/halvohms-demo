"use client";

import { useState, type FormEvent } from "react";
import { createDrug, DOSE_FORMS, ROUTES, updateDrug } from "@/lib/data";
import type { CatalogueDrug } from "@/lib/types";
import { koboToNaira } from "@/lib/utils/money";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

/** Add a drug to the catalogue (drug = "new") or edit one. */
export function DrugFormDialog({ drug, onClose }: { drug: CatalogueDrug | "new" | null; onClose: () => void }) {
  return (
    <Dialog open={!!drug} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto rounded-2xl sm:max-w-lg">{drug && <DrugForm key={drug === "new" ? "new" : drug.id} drug={drug === "new" ? null : drug} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

const opts = (values: readonly string[]) => values.map((v) => ({ value: v, label: v }));

function DrugForm({ drug, onClose }: { drug: CatalogueDrug | null; onClose: () => void }) {
  const [form, setForm] = useState({
    genericName: drug?.genericName ?? "",
    brandNames: drug?.brandNames.join(", ") ?? "",
    atcCode: drug?.atcCode ?? "",
    strength: drug?.strength ?? "",
    form: drug?.form ?? "tablet",
    route: drug?.route ?? "oral",
    unit: drug?.unit ?? "",
    defaultFrequency: drug?.defaultFrequency ?? "",
    naira: drug ? String(koboToNaira(drug.priceKobo)) : "",
    reorderLevel: String(drug?.reorderLevel ?? 50),
    controlled: drug?.controlled ?? false,
  });
  const [error, setError] = useState<string>();
  const text = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  function submit(event: FormEvent) {
    event.preventDefault();
    const input = { ...form, naira: form.naira.replace(/,/g, "") } as unknown as Parameters<typeof createDrug>[0];
    try {
      if (drug) updateDrug(drug.id, input);
      else createDrug(input);
      onClose();
    } catch (e) {
      const err = e as Error & { issues?: { message: string }[] };
      setError(err.issues?.[0]?.message ?? err.message);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="min-w-0 space-y-4">
      <DialogHeader>
        <DialogTitle>{drug ? `Edit ${drug.genericName}` : "Add a drug"}</DialogTitle>
        <DialogDescription>{drug ? "Prices are changed on each facility's price list." : "Generic name first. The drug gets this price at every facility; change it per facility on the price list."}</DialogDescription>
      </DialogHeader>
      <div className="grid gap-3 sm:grid-cols-2 [&>*]:min-w-0">
        <FormField id="dg-generic" label="Generic name">
          <Input id="dg-generic" className="h-10" value={form.genericName} onChange={text("genericName")} placeholder="e.g. Amoxicillin" />
        </FormField>
        <FormField id="dg-brands" label="Brand names" optional>
          <Input id="dg-brands" className="h-10" value={form.brandNames} onChange={text("brandNames")} placeholder="Comma separated" />
        </FormField>
        <FormField id="dg-atc" label="WHO ATC code">
          <Input id="dg-atc" className="h-10 font-mono uppercase" value={form.atcCode} onChange={text("atcCode")} placeholder="e.g. J01CA04" />
        </FormField>
        <FormField id="dg-strength" label="Strength">
          <Input id="dg-strength" className="h-10" value={form.strength} onChange={text("strength")} placeholder="e.g. 500 mg" />
        </FormField>
        <FormField id="dg-form" label="Form">
          <ChoiceSelect id="dg-form" value={form.form} onChange={(v) => setForm((f) => ({ ...f, form: v as typeof f.form }))} options={opts(DOSE_FORMS)} />
        </FormField>
        <FormField id="dg-route" label="Route">
          <ChoiceSelect id="dg-route" value={form.route} onChange={(v) => setForm((f) => ({ ...f, route: v as typeof f.route }))} options={opts(ROUTES)} />
        </FormField>
        <FormField id="dg-unit" label="Stock unit">
          <Input id="dg-unit" className="h-10" value={form.unit} onChange={text("unit")} placeholder="e.g. capsule, bottle 100 mL" />
        </FormField>
        <FormField id="dg-freq" label="Usual frequency">
          <Input id="dg-freq" className="h-10" value={form.defaultFrequency} onChange={text("defaultFrequency")} placeholder="e.g. 8 hourly" />
        </FormField>
        <FormField id="dg-price" label="Price per unit (₦)">
          <Input id="dg-price" className="h-10" inputMode="decimal" value={form.naira} onChange={text("naira")} disabled={!!drug} />
        </FormField>
        <FormField id="dg-reorder" label="Reorder level">
          <Input id="dg-reorder" className="h-10" inputMode="numeric" value={form.reorderLevel} onChange={text("reorderLevel")} />
        </FormField>
      </div>
      <div className="flex items-center gap-2">
        <Checkbox id="dg-controlled" checked={form.controlled} onCheckedChange={(c) => setForm((f) => ({ ...f, controlled: c === true }))} />
        <label htmlFor="dg-controlled" className="text-sm">
          Controlled drug (kept in the locked cupboard)
        </label>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive-foreground">
          {error}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">{drug ? "Save changes" : "Add drug"}</Button>
      </DialogFooter>
    </form>
  );
}
