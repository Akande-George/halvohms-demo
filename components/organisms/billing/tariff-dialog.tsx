"use client";

import { useState, type FormEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import { getPriceList, saveTariff, TARIFF_CATEGORIES, type TariffRow } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import { koboToNaira } from "@/lib/utils/money";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { CATEGORY_LABEL } from "./price-list-panel";

type Fixed = { code: string; name: string; naira: string };

/** Edit an HMO's agreed rates: a percentage of list price by category, and fixed prices for single items. */
export function TariffDialog({ row, facilityId, onClose }: { row: TariffRow | null; facilityId: string | null; onClose: () => void }) {
  return (
    <Dialog open={!!row} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto rounded-2xl sm:max-w-xl">{row && <TariffForm key={row.payerId} row={row} facilityId={facilityId} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function TariffForm({ row, facilityId, onClose }: { row: TariffRow; facilityId: string | null; onClose: () => void }) {
  const t = row.tariff;
  const [name, setName] = useState(t?.name ?? `${row.payerCode} agreed rates`);
  const [percent, setPercent] = useState<Record<string, string>>(Object.fromEntries(TARIFF_CATEGORIES.map((c) => [c, t?.categoryPercent[c]?.toString() ?? ""])));
  const [fixed, setFixed] = useState<Fixed[]>(t?.overrides.map((o) => ({ code: o.code, name: o.name, naira: String(koboToNaira(o.priceKobo)) })) ?? []);
  const [adding, setAdding] = useState("");
  const [error, setError] = useState<string>();
  // Fixed prices are for services; drugs follow the percentage
  const { data: items = [] } = useData(() => (facilityId ? getPriceList(facilityId).filter((p) => p.category !== "drug" && p.category !== "laboratory") : []), [facilityId]);

  function submit(event: FormEvent) {
    event.preventDefault();
    try {
      const categoryPercent = Object.fromEntries(Object.entries(percent).filter(([, v]) => v.trim() !== ""));
      saveTariff(row.payerId, { name, categoryPercent, overrides: fixed });
      onClose();
    } catch (e) {
      const err = e as Error & { issues?: { message: string }[] };
      setError(err.issues?.[0]?.message ?? err.message);
    }
  }

  return (
    <form onSubmit={submit} className="min-w-0 space-y-4">
      <DialogHeader>
        <DialogTitle>{row.payerName} tariff</DialogTitle>
        <DialogDescription>Applies to services the scheme covers. Leave a box empty to charge the list price.</DialogDescription>
      </DialogHeader>
      <FormField id="tariff-name" label="Name">
        <Input id="tariff-name" value={name} onChange={(e) => setName(e.target.value)} />
      </FormField>
      <fieldset className="min-w-0">
        <legend className="mb-2 text-sm font-medium">Percent of list price</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 [&>*]:min-w-0">
          {TARIFF_CATEGORIES.map((c) => (
            <div key={c}>
              <label htmlFor={`pct-${c}`} className="mb-1 block text-xs text-muted-foreground">
                {CATEGORY_LABEL[c]}
              </label>
              <div className="relative">
                <Input id={`pct-${c}`} inputMode="numeric" value={percent[c]} onChange={(e) => setPercent((p) => ({ ...p, [c]: e.target.value }))} placeholder="List" className="pr-8" />
                <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">%</span>
              </div>
            </div>
          ))}
        </div>
      </fieldset>
      <fieldset className="min-w-0 space-y-2">
        <legend className="mb-2 text-sm font-medium">Fixed prices</legend>
        {fixed.length === 0 && <p className="text-sm text-muted-foreground">None. Add one for a service with an agreed flat fee.</p>}
        {fixed.map((f, i) => (
          <div key={f.code} className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-sm">{f.name}</span>
            <label htmlFor={`fixed-${i}`} className="sr-only">
              Price for {f.name} in naira
            </label>
            <div className="relative w-28 shrink-0 sm:w-36">
              <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">₦</span>
              <Input id={`fixed-${i}`} inputMode="decimal" value={f.naira} onChange={(e) => setFixed((all) => all.map((x, j) => (j === i ? { ...x, naira: e.target.value } : x)))} className="pl-7" />
            </div>
            <Button type="button" variant="ghost" size="icon" aria-label={`Remove the fixed price for ${f.name}`} onClick={() => setFixed((all) => all.filter((_, j) => j !== i))}>
              <Trash2 aria-hidden />
            </Button>
          </div>
        ))}
        {facilityId && (
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-0 flex-1">
              <label htmlFor="fixed-add" className="mb-1 block text-xs text-muted-foreground">
                Add a service
              </label>
              <ChoiceSelect id="fixed-add" value={adding} onChange={setAdding} placeholder="Choose a service" options={items.filter((p) => !fixed.some((f) => f.code === p.code)).map((p) => ({ value: p.code, label: p.name }))} />
            </div>
            <Button
              type="button"
              variant="outline"
              disabled={!adding}
              onClick={() => {
                const item = items.find((p) => p.code === adding);
                if (item) setFixed((all) => [...all, { code: item.code, name: item.name, naira: String(koboToNaira(item.priceKobo)) }]);
                setAdding("");
              }}
            >
              <Plus aria-hidden /> Add
            </Button>
          </div>
        )}
      </fieldset>
      {error && (
        <p role="alert" className="text-sm text-destructive-foreground">
          {error}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Save tariff</Button>
      </DialogFooter>
    </form>
  );
}
