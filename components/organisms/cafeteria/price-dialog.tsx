"use client";

import { useState, type FormEvent } from "react";
import { changeMenuPrice, priceChangeSchema } from "@/lib/data";
import type { MenuItem } from "@/lib/types";
import { koboToNaira, formatNaira } from "@/lib/utils/money";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

/** Change a dish's price. The reason goes in the audit log. */
export function PriceDialog({ dish, onClose }: { dish: MenuItem | null; onClose: () => void }) {
  return (
    <Dialog open={!!dish} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl sm:max-w-md">{dish && <PriceForm key={dish.id} dish={dish} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function PriceForm({ dish, onClose }: { dish: MenuItem; onClose: () => void }) {
  const [priceNaira, setPrice] = useState(String(koboToNaira(dish.priceKobo)));
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = priceChangeSchema.safeParse({ priceNaira, reason });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      return setErrors(next);
    }
    try {
      changeMenuPrice(dish.id, parsed.data);
      onClose();
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>Change the price of {dish.name}</DialogTitle>
        <DialogDescription>Now {formatNaira(dish.priceKobo)}. Sales already made keep their old price.</DialogDescription>
      </DialogHeader>
      <FormField id="price-new" label="New price (₦)" error={errors.priceNaira}>
        <Input id="price-new" inputMode="decimal" value={priceNaira} onChange={(e) => setPrice(e.target.value)} aria-invalid={!!errors.priceNaira || undefined} />
      </FormField>
      <FormField id="price-reason" label="Reason" error={errors.reason}>
        <Input id="price-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="For example: Price of yam has gone up" aria-invalid={!!errors.reason || undefined} />
      </FormField>
      {errors.form && (
        <p role="alert" className="rounded-lg bg-destructive-tint px-3 py-2 text-sm text-destructive-foreground">
          {errors.form}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Save price</Button>
      </DialogFooter>
    </form>
  );
}
