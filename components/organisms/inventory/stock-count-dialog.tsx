"use client";

import { useState, type FormEvent } from "react";
import { adjustStock, stockCountSchema } from "@/lib/data";
import type { StockBatch } from "@/lib/types";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { RichTextEditor } from "@/components/ui/rich-text-editor";

/** After counting a shelf: set the real quantity of one batch. The difference and reason go on the stock ledger. */
export function StockCountDialog({ batch, itemName, onClose }: { batch: StockBatch | null; itemName: string; onClose: () => void }) {
  return (
    <Dialog open={!!batch} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl sm:max-w-md">{batch && <CountForm batch={batch} itemName={itemName} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function CountForm({ batch, itemName, onClose }: { batch: StockBatch; itemName: string; onClose: () => void }) {
  const [quantity, setQuantity] = useState(String(batch.quantity));
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const diff = /^\d+$/.test(quantity) ? Number(quantity) - batch.quantity : 0;

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = stockCountSchema.safeParse({ quantity, reason });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      return setErrors(next);
    }
    try {
      adjustStock(batch.id, parsed.data);
      onClose();
    } catch (e) {
      setErrors({ quantity: (e as Error).message });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>Stock count</DialogTitle>
        <DialogDescription>
          {itemName}, batch <span className="font-mono">{batch.batchNumber}</span>. The system says {batch.quantity}.
        </DialogDescription>
      </DialogHeader>
      <FormField id="count-qty" label="Counted on the shelf" error={errors.quantity} hint={diff !== 0 ? `${diff > 0 ? "+" : ""}${diff} against the system` : undefined}>
        <Input id="count-qty" inputMode="numeric" className="h-10 w-32 font-mono" value={quantity} onChange={(e) => setQuantity(e.target.value)} aria-invalid={!!errors.quantity || undefined} />
      </FormField>
      <FormField id="count-reason" label="Why it is different" error={errors.reason}>
        <RichTextEditor id="count-reason" rows={2} value={reason} onValueChange={(v) => setReason(v)} placeholder="For example: 2 packs found damaged at monthly count" aria-invalid={!!errors.reason || undefined} />
      </FormField>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Save count</Button>
      </DialogFooter>
    </form>
  );
}
