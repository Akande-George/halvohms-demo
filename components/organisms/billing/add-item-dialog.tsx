"use client";

import { useState, type FormEvent } from "react";
import { addInvoiceItem, getPriceList, invoiceItemSchema } from "@/lib/data";
import type { PriceListItem } from "@/lib/types";
import { formatNaira } from "@/lib/utils/money";
import { FormField } from "@/components/molecules/form-field";
import { SearchField } from "@/components/molecules/search-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils/cn";

/** Add a price-list item to the bill (e.g. medical report, card replacement, dressing). */
export function AddItemDialog({ invoiceId, facilityId, open, onClose }: { invoiceId: string; facilityId: string; open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl sm:max-w-lg">{open && <AddItemForm invoiceId={invoiceId} facilityId={facilityId} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function AddItemForm({ invoiceId, facilityId, onClose }: { invoiceId: string; facilityId: string; onClose: () => void }) {
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<PriceListItem | null>(null);
  const [quantity, setQuantity] = useState("1");
  const [error, setError] = useState<string>();
  const results = search.trim().length >= 2 ? getPriceList(facilityId, { search }).slice(0, 8) : [];

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = invoiceItemSchema.safeParse({ priceItemId: picked?.id ?? "", quantity });
    if (!parsed.success) return setError(parsed.error.issues[0].message);
    try {
      addInvoiceItem(invoiceId, parsed.data);
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>Add an item</DialogTitle>
        <DialogDescription>Charged at this facility&apos;s price. If the patient&apos;s plan covers it, the HMO share is worked out automatically.</DialogDescription>
      </DialogHeader>
      <SearchField id="item-search" value={search} onChange={setSearch} label="Search the price list" placeholder="For example: medical report, dressing" />
      {results.length > 0 && (
        <ul className="max-h-60 divide-y overflow-y-auto rounded-xl border" aria-label="Price list matches">
          {results.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => setPicked(p)}
                aria-pressed={picked?.id === p.id}
                className={cn("flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm hover:bg-muted", picked?.id === p.id && "bg-accent text-accent-foreground")}
              >
                <span>{p.name}</span>
                <span className="font-semibold tabular-nums">{formatNaira(p.priceKobo)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {search.trim().length >= 2 && results.length === 0 && <p className="text-sm text-muted-foreground">Nothing on the price list matches.</p>}
      <FormField id="item-qty" label="Quantity" error={error}>
        <Input id="item-qty" inputMode="numeric" className="h-10 w-28" value={quantity} onChange={(e) => setQuantity(e.target.value.replace(/\D/g, ""))} />
      </FormField>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={!picked}>
          Add {picked ? `${picked.name}` : "item"}
        </Button>
      </DialogFooter>
    </form>
  );
}
