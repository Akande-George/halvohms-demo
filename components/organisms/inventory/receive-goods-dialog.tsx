"use client";

import { useState, type FormEvent } from "react";
import { receivePurchaseOrder, type OrderRow } from "@/lib/data";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

/**
 * Goods received note: for each line still to come, type what arrived today,
 * with the batch number and expiry printed on the pack. Short deliveries are
 * fine: the order stays "part received" until everything is in.
 */
export function ReceiveGoodsDialog({ row, onClose }: { row: OrderRow | null; onClose: () => void }) {
  return (
    <Dialog open={!!row} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl sm:max-w-2xl">{row && <ReceiveForm row={row} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

interface Entry {
  quantity: string;
  batchNumber: string;
  expiryDate: string;
}

function ReceiveForm({ row, onClose }: { row: OrderRow; onClose: () => void }) {
  // Only lines with something still to come, keeping their place on the order
  const open = row.lines.map((l, lineIndex) => ({ ...l, lineIndex })).filter((l) => l.outstanding > 0);
  const [entries, setEntries] = useState<Entry[]>(open.map((l) => ({ quantity: String(l.outstanding), batchNumber: "", expiryDate: "" })));
  const [error, setError] = useState<string>();
  const set = (i: number, patch: Partial<Entry>) => setEntries(entries.map((e, j) => (j === i ? { ...e, ...patch } : e)));

  function submit(event: FormEvent) {
    event.preventDefault();
    const bad = entries.findIndex((e) => e.quantity.trim() !== "" && !/^\d+$/.test(e.quantity.trim()));
    if (bad >= 0) return setError(`${open[bad].name}: whole numbers only.`);
    try {
      receivePurchaseOrder(
        row.order.id,
        open.map((l, i) => ({
          lineIndex: l.lineIndex,
          quantity: Number(entries[i].quantity || 0),
          batchNumber: entries[i].batchNumber.trim() || undefined,
          expiryDate: entries[i].expiryDate || undefined,
        })),
      );
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>Receive goods on {row.order.poNumber}</DialogTitle>
        <DialogDescription>From {row.order.supplier}. Enter 0 for anything that did not come today. Each line becomes a new batch on the shelf.</DialogDescription>
      </DialogHeader>
      <ul className="divide-y rounded-xl border">
        {open.map((l, i) => (
          <li key={l.itemId} className="space-y-2 px-3 py-3">
            <p className="text-sm font-medium">
              {l.name} <span className="font-normal text-muted-foreground">· {l.outstanding} still to come{l.received > 0 ? ` (${l.received} already in)` : ""}</span>
            </p>
            <div className="grid gap-2 sm:grid-cols-3">
              <label className="space-y-1 text-xs text-muted-foreground">
                Arrived today
                <Input inputMode="numeric" className="h-9 font-mono" value={entries[i].quantity} onChange={(e) => set(i, { quantity: e.target.value })} />
              </label>
              <label className="space-y-1 text-xs text-muted-foreground">
                Batch number{l.itemType === "drug" ? "" : " (optional)"}
                <Input className="h-9 font-mono" value={entries[i].batchNumber} onChange={(e) => set(i, { batchNumber: e.target.value })} placeholder={l.itemType === "drug" ? "From the pack" : ""} />
              </label>
              <label className="space-y-1 text-xs text-muted-foreground">
                Expiry date{l.itemType === "drug" ? "" : " (optional)"}
                <Input type="date" className="h-9" value={entries[i].expiryDate} onChange={(e) => set(i, { expiryDate: e.target.value })} />
              </label>
            </div>
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="text-sm font-medium text-destructive-foreground">
          {error}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Put on the shelf</Button>
      </DialogFooter>
    </form>
  );
}
