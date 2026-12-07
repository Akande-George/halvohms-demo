"use client";

import { useState, type FormEvent } from "react";
import { addPriceItem, getArchivedPrices, MANUAL_PRICE_CATEGORIES, setPriceItemArchived } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import { formatNaira } from "@/lib/utils/money";
import { CodeChip } from "@/components/atoms/code-chip";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { CATEGORY_LABEL } from "./price-list-panel";

/** Add a service (e.g. "Ear syringing") to one facility's price list. */
export function AddPriceDialog({ facilityId, open, onClose }: { facilityId: string; open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl sm:max-w-md">{open && <AddPriceForm facilityId={facilityId} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function AddPriceForm({ facilityId, onClose }: { facilityId: string; onClose: () => void }) {
  const [form, setForm] = useState({ name: "", category: "procedure", naira: "" });
  const [error, setError] = useState<string>();
  function submit(event: FormEvent) {
    event.preventDefault();
    try {
      addPriceItem(facilityId, { ...form, naira: form.naira.replace(/,/g, "") } as Parameters<typeof addPriceItem>[1]);
      onClose();
    } catch (e) {
      const err = e as Error & { issues?: { message: string }[] };
      setError(err.issues?.[0]?.message ?? err.message);
    }
  }
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>Add to the price list</DialogTitle>
        <DialogDescription>Services and charges only. Drugs, lab tests and bed charges come from their own lists.</DialogDescription>
      </DialogHeader>
      <FormField id="np-name" label="Name">
        <Input id="np-name" className="h-10" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Ear syringing" />
      </FormField>
      <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
        <FormField id="np-category" label="Category">
          <ChoiceSelect id="np-category" value={form.category} onChange={(v) => setForm({ ...form, category: v })} options={MANUAL_PRICE_CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABEL[c] }))} />
        </FormField>
        <FormField id="np-naira" label="Price (₦)">
          <Input id="np-naira" className="h-10" inputMode="decimal" value={form.naira} onChange={(e) => setForm({ ...form, naira: e.target.value.replace(/[^\d.,]/g, "") })} />
        </FormField>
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
        <Button type="submit">Add</Button>
      </DialogFooter>
    </form>
  );
}

/** Items taken off this facility's price list, with a way to put them back. */
export function RemovedPrices({ facilityId }: { facilityId: string }) {
  const { data: removed = [] } = useData(() => getArchivedPrices(facilityId), [facilityId]);
  const [error, setError] = useState<string>();
  if (removed.length === 0) return null;
  return (
    <Card className="gap-0 py-0 shadow-soft ring-border">
      <h2 className="border-b px-5 py-3 text-sm font-semibold">Removed from the list ({removed.length})</h2>
      <ul className="divide-y">
        {removed.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-2 text-sm">
            <span className="min-w-0">
              {p.name} <CodeChip>{p.code}</CodeChip>
              <span className="ml-2 text-muted-foreground tabular-nums">{formatNaira(p.priceKobo)}</span>
            </span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                try {
                  setPriceItemArchived(p.id, false);
                  setError(undefined);
                } catch (e) {
                  setError((e as Error).message);
                }
              }}
            >
              Restore
            </Button>
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="px-5 pb-3 text-sm text-destructive-foreground">
          {error}
        </p>
      )}
    </Card>
  );
}
