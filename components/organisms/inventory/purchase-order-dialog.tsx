"use client";

import { useState, type FormEvent } from "react";
import { createPurchaseOrder, purchaseOrderSchema } from "@/lib/data";
import { formatNaira, nairaToKobo } from "@/lib/utils/money";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ItemLinesEditor, issuesByField, type DraftLine } from "./item-lines-editor";

/** Suppliers the group already buys from (the box still takes any name). */
const KNOWN_SUPPLIERS = ["Ilorin Medical Supplies Ltd", "Lagos Pharma Distributors", "Kwara Drug Depot", "Harmony Pharmaceuticals Ltd", "Emzor Pharmaceutical Industries", "Fidson Healthcare Plc"];

/** Start a purchase order. It is saved as a draft; sending it to the supplier is a separate step. */
export function PurchaseOrderDialog({ facilityId, open, onClose }: { facilityId: string; open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl sm:max-w-2xl">{open && <OrderForm facilityId={facilityId} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function OrderForm({ facilityId, onClose }: { facilityId: string; onClose: () => void }) {
  const [supplier, setSupplier] = useState("");
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  // Running total while typing (bad numbers count as 0)
  const total = lines.reduce((sum, l) => sum + (Number(l.quantity) || 0) * nairaToKobo(Number(l.unitCostNaira) || 0), 0);

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = purchaseOrderSchema.safeParse({
      supplier,
      lines: lines.map((l) => ({ itemType: l.itemType, itemId: l.itemId, quantity: l.quantity, unitCostNaira: l.unitCostNaira })),
    });
    if (!parsed.success) return setErrors(issuesByField(parsed.error.issues, lines));
    try {
      createPurchaseOrder(parsed.data, facilityId);
      onClose();
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>New purchase order</DialogTitle>
        <DialogDescription>Saved as a draft. Check it, then send it to the supplier. Unit costs start at the usual buying price.</DialogDescription>
      </DialogHeader>
      <FormField id="po-supplier" label="Supplier" error={errors.supplier}>
        <Input id="po-supplier" list="po-suppliers" className="h-10" value={supplier} onChange={(e) => setSupplier(e.target.value)} aria-invalid={!!errors.supplier || undefined} />
        <datalist id="po-suppliers">
          {KNOWN_SUPPLIERS.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      </FormField>
      <ItemLinesEditor id="po-items" lines={lines} onChange={setLines} withCost error={errors.lines} />
      <p className="flex justify-between rounded-lg bg-muted/60 px-3 py-2 text-sm">
        <span className="text-muted-foreground">Order total</span>
        <span className="font-mono font-semibold tabular-nums">{formatNaira(total)}</span>
      </p>
      {errors.form && <p className="text-sm font-medium text-destructive-foreground">{errors.form}</p>}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Save draft</Button>
      </DialogFooter>
    </form>
  );
}
