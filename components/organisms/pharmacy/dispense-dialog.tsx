"use client";

import { SummaryList, useConfirm } from "@/components/molecules/confirm-provider";
import { useState, type FormEvent } from "react";
import { dispense, dispenseSchema, previewDispense, type PharmacyQueueItem } from "@/lib/data";
import { formatDate } from "@/lib/utils/time";
import { CheckRow } from "@/components/molecules/check-row";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

/**
 * Hand over a prescription. Shows which batches will be used (earliest expiry
 * first) and asks the pharmacist to confirm they counselled the patient.
 * If stock is short, a part quantity can be given now and the rest later.
 */
export function DispenseDialog({ item, onClose }: { item: PharmacyQueueItem | null; onClose: () => void }) {
  // The form is keyed by prescription so it starts fresh for each one
  return (
    <Dialog open={item !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl sm:max-w-md">{item && <DispenseForm key={item.request.id} item={item} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function DispenseForm({ item, onClose }: { item: PharmacyQueueItem; onClose: () => void }) {
  const most = Math.min(item.remaining, item.inStock);
  const [quantity, setQuantity] = useState(String(most));
  const [counselled, setCounselled] = useState(false);
  const [errors, setErrors] = useState<{ quantity?: string; counselled?: string; form?: string }>({});
  const confirm = useConfirm();
  const rx = item.request;
  const n = Number(quantity);
  const plan = Number.isInteger(n) && n > 0 && n <= most ? previewDispense(rx.id, n) : [];

  async function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = dispenseSchema.safeParse({ quantity, counselled });
    const fieldErrors = parsed.success ? {} : parsed.error.flatten().fieldErrors;
    const next = { quantity: fieldErrors.quantity?.[0], counselled: fieldErrors.counselled?.[0] };
    if (parsed.success && parsed.data.quantity > most) next.quantity = `At most ${most} (${item.remaining} left to give, ${item.inStock} in stock)`;
    if (next.quantity || next.counselled) {
      setErrors(next);
      document.getElementById(next.quantity ? "dispense-qty" : "dispense-counselled")?.focus();
      return;
    }
    const ok = await confirm({
      title: "Hand over this medicine?",
      description: "The stock is taken from the shelf and the medicine goes on the bill. This cannot be undone.",
      confirmLabel: "Dispense",
      kind: "permanent",
      details: <SummaryList rows={[["Patient", item.patient.name], ["Medicine", rx.medication.display], ["Quantity", quantity]]} />,
    });
    if (!ok) return;
    try {
      dispense(rx.id, { quantity: Number(quantity), counselled: true });
      onClose();
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>
          Dispense {rx.genericName} {rx.strength}
        </DialogTitle>
        <DialogDescription>
          {item.patient.name}: {rx.dose}, {rx.frequency}, for {rx.durationDays} days. Added to the invoice{item.payerName ? ` (billed to ${item.payerName})` : ""}.
        </DialogDescription>
      </DialogHeader>

      <FormField
        id="dispense-qty"
        label={`Quantity (${rx.form})`}
        error={errors.quantity}
        hint={most < item.remaining ? `Only ${item.inStock} in stock: give this now and the rest when stock arrives.` : `${item.remaining} to give`}
      >
        <Input id="dispense-qty" inputMode="numeric" className="h-10 w-32 font-mono" value={quantity} onChange={(e) => setQuantity(e.target.value)} aria-invalid={!!errors.quantity || undefined} />
      </FormField>

      {plan.length > 0 && (
        <div className="rounded-xl border p-3">
          <p className="mb-2 text-xs font-medium text-muted-foreground">From these batches (earliest expiry first)</p>
          <ul className="space-y-1 text-sm">
            {plan.map((b) => (
              <li key={b.batchNumber} className="flex justify-between gap-3">
                <span className="font-mono">{b.batchNumber}</span>
                <span className="text-muted-foreground">expires {formatDate(b.expiryDate)}</span>
                <span className="font-medium tabular-nums">× {b.quantity}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {item.allergies.length > 0 && (
        <p className="rounded-lg bg-destructive-tint px-3 py-2 text-sm text-destructive-foreground">
          Allergies: {item.allergies.map((a) => `${a.substance} (${a.reaction})`).join("; ")}. Check before handing over.
        </p>
      )}

      <div>
        <CheckRow
          id="dispense-counselled"
          checked={counselled}
          onChange={setCounselled}
          label="I explained how and when to take it"
          description="Dose, timing, how long, common side effects, and what to do if they happen"
        />
        {errors.counselled && <p className="mt-1.5 text-xs font-medium text-destructive-foreground">{errors.counselled}</p>}
      </div>

      {errors.form && (
        <p role="alert" className="text-sm font-medium text-destructive-foreground">
          {errors.form}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Hand over</Button>
      </DialogFooter>
    </form>
  );
}
