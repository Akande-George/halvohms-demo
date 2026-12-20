"use client";

import { PauseCircle } from "lucide-react";
import { previewDispense, type PharmacyQueueItem } from "@/lib/data";
import { formatDate } from "@/lib/utils/time";
import { StatusBadge } from "@/components/atoms/status-badge";
import { stockState } from "@/components/molecules/prescription-ticket";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils/cn";

export interface LineChoice {
  selected: boolean;
  quantity: string;
}

/** The most that can be handed over now: what is still owed, or the stock, whichever is smaller. */
export const mostFor = (item: PharmacyQueueItem) => Math.min(item.remaining, item.inStock);

/** Why a medicine cannot be given now, or null if it can. */
export function blockedReason(item: PharmacyQueueItem): string | null {
  if (item.request.requestStatus === "on-hold") return "On hold while the prescriber is queried";
  if (item.inStock === 0) return "Out of stock";
  return null;
}

/**
 * One medicine in the dispense window: a tick box to include it, the
 * quantity to give, and the batches it will come from.
 */
export function DispenseLine({ item, choice, error, onChange }: { item: PharmacyQueueItem; choice: LineChoice; error?: string; onChange: (next: LineChoice) => void }) {
  const rx = item.request;
  const id = `dispense-${rx.id}`;
  const blocked = blockedReason(item);
  const most = mostFor(item);
  const stock = stockState(item);
  const n = Number(choice.quantity);
  const plan = choice.selected && Number.isInteger(n) && n > 0 && n <= most ? previewDispense(rx.id, n) : [];

  return (
    <li className={cn("space-y-2 rounded-xl border p-3", choice.selected && "border-primary/40 bg-accent/40", blocked && "bg-muted/50")}>
      <div className="flex items-start gap-3">
        <Checkbox
          id={id}
          checked={choice.selected}
          disabled={!!blocked}
          onCheckedChange={(v) => onChange({ ...choice, selected: v === true })}
          className="mt-0.5 size-5"
          aria-describedby={`${id}-how`}
        />
        <div className="min-w-0 flex-1">
          <Label htmlFor={id} className="leading-snug font-semibold">
            {rx.genericName} {rx.strength} <span className="font-normal text-muted-foreground">{rx.form}</span>
          </Label>
          <p id={`${id}-how`} className="mt-0.5 text-xs text-muted-foreground">
            {rx.dose}, {rx.frequency}, for {rx.durationDays} days · {item.remaining} to give
          </p>
        </div>
        <StatusBadge tone={stock.tone}>{stock.label}</StatusBadge>
      </div>

      {blocked ? (
        <p className="flex items-center gap-1.5 pl-8 text-xs text-muted-foreground">
          {rx.requestStatus === "on-hold" && <PauseCircle aria-hidden className="size-3.5" />} {blocked}. It stays in the queue.
        </p>
      ) : (
        choice.selected && (
          <div className="space-y-2 pl-8">
            <div className="flex items-center gap-2">
              <Label htmlFor={`${id}-qty`} className="text-xs text-muted-foreground">
                Quantity ({rx.form})
              </Label>
              <Input
                id={`${id}-qty`}
                inputMode="numeric"
                className="h-8 w-20 font-mono"
                value={choice.quantity}
                onChange={(e) => onChange({ ...choice, quantity: e.target.value })}
                aria-invalid={!!error || undefined}
                aria-describedby={error ? `${id}-error` : undefined}
              />
              {most < item.remaining && <span className="text-xs text-warning-foreground">Part: the rest when stock arrives</span>}
            </div>
            {error && (
              <p id={`${id}-error`} className="text-xs font-medium text-destructive-foreground">
                {error}
              </p>
            )}
            {plan.length > 0 && (
              <ul className="space-y-0.5 text-xs text-muted-foreground" aria-label="Batches, earliest expiry first">
                {plan.map((b) => (
                  <li key={b.batchNumber} className="flex justify-between gap-3">
                    <span className="font-mono">{b.batchNumber}</span>
                    <span>expires {formatDate(b.expiryDate)}</span>
                    <span className="font-medium tabular-nums text-foreground">× {b.quantity}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )
      )}
    </li>
  );
}
