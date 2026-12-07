"use client";

import { useState, type FormEvent } from "react";
import { Ban, Banknote, CreditCard, Landmark, Receipt } from "lucide-react";
import { voidSale, voidSaleSchema, type CafeteriaDesk, type SaleRow } from "@/lib/data";
import { cn } from "@/lib/utils/cn";
import { formatNaira } from "@/lib/utils/money";
import { formatTime } from "@/lib/utils/time";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { FormField } from "@/components/molecules/form-field";
import { StatTile } from "@/components/molecules/stat-tile";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PAYMENT_LABEL } from "./cafeteria-labels";

/** Today's takings by payment method, and every sale. The manager can void a sale made in error. */
export function SalesPanel({ desk }: { desk: CafeteriaDesk }) {
  const [voiding, setVoiding] = useState<SaleRow | null>(null);
  const { totals } = desk;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile icon={Banknote} tone="ok" label="Cash" value={formatNaira(totals.byMethod.cash)} hint={`${totals.count} sales today`} />
        <StatTile icon={CreditCard} tone="brand" label="Card (POS)" value={formatNaira(totals.byMethod.pos)} index={1} />
        <StatTile icon={Landmark} tone="info" label="Bank transfer" value={formatNaira(totals.byMethod["bank-transfer"])} index={2} />
        <StatTile icon={Receipt} tone="violet" label="On hospital bills" value={formatNaira(totals.billedKobo)} hint="Collected by the cashier" index={3} />
      </div>
      <Card className="shadow-soft gap-0 py-0 ring-border">
        {desk.sales.length === 0 ? (
          <EmptyState icon={Receipt} title="No sales yet today">
            Sales from the Till tab appear here.
          </EmptyState>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Time</TableHead>
                <TableHead>Sale</TableHead>
                <TableHead>For</TableHead>
                <TableHead className="hidden md:table-cell">Items</TableHead>
                <TableHead>Paid by</TableHead>
                <TableHead className="text-right">Total</TableHead>
                {desk.can.approve && <TableHead className="w-12"><span className="sr-only">Actions</span></TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {desk.sales.map((s) => {
                const voided = s.saleStatus === "voided";
                return (
                  <TableRow key={s.id} className={cn(voided && "text-muted-foreground")}>
                    <TableCell className="tabular-nums">{formatTime(s.soldAt)}</TableCell>
                    <TableCell className="font-mono text-xs">{s.saleNumber}</TableCell>
                    <TableCell>
                      {s.buyerName}
                      {voided && (
                        <span className="mt-1 block">
                          <StatusBadge tone="danger">Voided</StatusBadge> <span className="text-xs">{s.voidReason}</span>
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="hidden max-w-xs truncate md:table-cell">{s.lines.map((l) => `${l.quantity} × ${l.name}`).join(", ")}</TableCell>
                    <TableCell>{PAYMENT_LABEL[s.paymentMethod]}</TableCell>
                    <TableCell className={cn("text-right font-medium tabular-nums", voided && "line-through")}>{formatNaira(s.totalKobo)}</TableCell>
                    {desk.can.approve && (
                      <TableCell>
                        {!voided && (
                          <Button variant="ghost" size="icon" className="size-8" aria-label={`Void sale ${s.saleNumber}`} onClick={() => setVoiding(s)}>
                            <Ban aria-hidden />
                          </Button>
                        )}
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Card>
      <VoidDialog sale={voiding} onClose={() => setVoiding(null)} />
    </div>
  );
}

function VoidDialog({ sale, onClose }: { sale: SaleRow | null; onClose: () => void }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const close = () => {
    setReason("");
    setError("");
    onClose();
  };
  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = voidSaleSchema.safeParse({ reason });
    if (!parsed.success) return setError(parsed.error.issues[0].message);
    try {
      voidSale(sale!.id, parsed.data);
      close();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <Dialog open={!!sale} onOpenChange={(o) => !o && close()}>
      <DialogContent className="rounded-2xl sm:max-w-md">
        <form onSubmit={submit} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>Void sale {sale?.saleNumber}?</DialogTitle>
            <DialogDescription>
              The sale stays on record, marked voided. {sale?.paymentMethod === "patient-bill" ? "The charge is reversed on the patient's bill." : "Give the money back to the customer."}
            </DialogDescription>
          </DialogHeader>
          <FormField id="void-reason" label="Reason" error={error}>
            <Input id="void-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="For example: Rung up twice by mistake" aria-invalid={!!error || undefined} />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button type="submit" variant="destructive">
              Void sale
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
