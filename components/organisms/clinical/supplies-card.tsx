"use client";

import { useState } from "react";
import { PackagePlus } from "lucide-react";
import { chargeSupplies, getSuppliesUsed, getSupplyOptions } from "@/lib/data";
import { useData, useSession } from "@/lib/hooks/use-data";
import { can } from "@/lib/permissions";
import { formatNaira } from "@/lib/utils/money";
import { formatTime } from "@/lib/utils/time";
import { StatusBadge } from "@/components/atoms/status-badge";
import { SummaryList, useConfirm } from "@/components/molecules/confirm-provider";
import { PanelCard } from "@/components/molecules/panel-card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

/**
 * Supplies used on this patient (cannula, giving set...). Adding them takes
 * them out of the facility's stock and puts them on the bill in one step.
 */
export function SuppliesCard({ encounterId, facilityId, open: visitOpen }: { encounterId: string; facilityId: string; open: boolean }) {
  const { user } = useSession();
  const [adding, setAdding] = useState(false);
  const { data: used = [] } = useData(() => getSuppliesUsed(encounterId), [encounterId]);
  const canAdd = visitOpen && !!user && can(user.role, "encounters", "update");

  return (
    <PanelCard
      title="Supplies used"
      description="Taken from stock and added to the bill"
      action={
        canAdd && (
          <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
            <PackagePlus aria-hidden /> Add
          </Button>
        )
      }
    >
      {used.length === 0 ? (
        <p className="px-5 pb-4 text-sm text-muted-foreground">None charged yet</p>
      ) : (
        <ul className="divide-y border-t text-sm">
          {used.map((l) => (
            <li key={l.id} className="flex items-center justify-between gap-2 px-5 py-2">
              <span>
                {l.description} × {l.quantity}
                <span className="block text-xs text-muted-foreground">{formatTime(l.addedAt)}</span>
              </span>
              <span className="text-right tabular-nums">
                {formatNaira(l.totalKobo)}
                {l.payer === "insurance" && (
                  <StatusBadge tone="info" dot={false} className="ml-2">
                    HMO
                  </StatusBadge>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      <SuppliesDialog open={adding} encounterId={encounterId} facilityId={facilityId} onClose={() => setAdding(false)} />
    </PanelCard>
  );
}

function SuppliesDialog({ open, encounterId, facilityId, onClose }: { open: boolean; encounterId: string; facilityId: string; onClose: () => void }) {
  const { data: options = [] } = useData(() => (open ? getSupplyOptions(facilityId) : []), [open, facilityId]);
  const [qty, setQty] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>();
  const confirm = useConfirm();

  function close() {
    setQty({});
    setError(undefined);
    onClose();
  }
  async function save() {
    const chosen = options.filter((o) => Number(qty[o.itemId] || 0) > 0);
    if (chosen.length) {
      const ok = await confirm({
        title: "Add these supplies to the bill?",
        description: "They are taken from stock and charged to the patient. This cannot be undone.",
        confirmLabel: "Add to bill",
        kind: "permanent",
        details: <SummaryList rows={chosen.map((o) => [o.name, `× ${qty[o.itemId]}`])} />,
      });
      if (!ok) return;
    }
    try {
      chargeSupplies(
        encounterId,
        options.map((o) => ({ itemId: o.itemId, quantity: Number(qty[o.itemId] || 0) })),
      );
      close();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="rounded-2xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Supplies used</DialogTitle>
          <DialogDescription>Enter how many of each were used on this patient.</DialogDescription>
        </DialogHeader>
        <ul className="space-y-3">
          {options.map((o) => (
            <li key={o.itemId} className="flex items-center gap-3">
              <label htmlFor={`sup-${o.itemId}`} className="min-w-0 flex-1 text-sm">
                <span className="font-medium">{o.name}</span>
                <span className="block text-xs text-muted-foreground">
                  {formatNaira(o.priceKobo)} per {o.unit} · {o.inStock} in stock
                </span>
              </label>
              <Input id={`sup-${o.itemId}`} inputMode="numeric" className="w-20" value={qty[o.itemId] ?? ""} placeholder="0" disabled={o.inStock === 0} onChange={(e) => setQty((q) => ({ ...q, [o.itemId]: e.target.value }))} />
            </li>
          ))}
        </ul>
        {error && (
          <p role="alert" className="text-sm text-destructive-foreground">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button onClick={save}>Add to bill</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
