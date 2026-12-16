"use client";

import { useState } from "react";
import { PackagePlus, Plus, Send } from "lucide-react";
import { cancelPurchaseOrder, sendPurchaseOrder, type InventoryDesk, type OrderRow } from "@/lib/data";
import { formatNaira } from "@/lib/utils/money";
import { formatDateTime } from "@/lib/utils/time";
import { cn } from "@/lib/utils/cn";
import { richTextToPlain } from "@/lib/utils/rich-text";
import { CodeChip } from "@/components/atoms/code-chip";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PurchaseOrderDialog } from "./purchase-order-dialog";
import { ReasonDialog } from "../reason-dialog";
import { ReceiveGoodsDialog } from "./receive-goods-dialog";
import { ORDER_STATUS } from "./status-labels";

/**
 * Purchase orders: draft → sent to the supplier → goods received (perhaps
 * over several deliveries). Each delivery becomes a batch on the shelf.
 */
export function OrdersPanel({ rows, can, scope, onError }: { rows: OrderRow[]; can: InventoryDesk["can"]; scope: string; onError: (e: Error | null) => void }) {
  const [creating, setCreating] = useState(false);
  const [receiving, setReceiving] = useState<OrderRow | null>(null);
  const [cancelling, setCancelling] = useState<OrderRow | null>(null);

  const run = (action: () => void) => {
    try {
      action();
      onError(null);
    } catch (e) {
      onError(e as Error);
    }
  };
  const needsMe = (r: OrderRow) => (can.sendOrder && r.order.poStatus === "draft") || (can.receiveOrder && (r.order.poStatus === "sent" || r.order.poStatus === "partly-received"));
  const sorted = [...rows].sort((a, b) => Number(needsMe(b)) - Number(needsMe(a)));

  return (
    <div className="space-y-3">
      {can.createOrder && (
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => setCreating(true)} disabled={scope === "all"}>
            <Plus aria-hidden /> New purchase order
          </Button>
          {scope === "all" && <span className="text-sm text-muted-foreground">Choose a facility in the top bar to order for it.</span>}
        </div>
      )}

      {sorted.length === 0 ? (
        <Card className="py-0 shadow-soft ring-border">
          <EmptyState icon={PackagePlus} title="No purchase orders yet">
            Orders to suppliers appear here, from draft to delivered.
          </EmptyState>
        </Card>
      ) : (
        <ul className="grid gap-3 xl:grid-cols-2">
          {sorted.map((r) => {
            const po = r.order;
            const status = po.poStatus;
            const live = status === "sent" || status === "partly-received";
            return (
              <li key={po.id}>
                <Card className={cn("shadow-soft h-full gap-3 p-4 ring-border", needsMe(r) && "ring-primary/50")}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 font-semibold">
                        <CodeChip>{po.poNumber}</CodeChip> {po.supplier}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {r.createdByName} · {formatDateTime(po.createdAt)}
                        {scope === "all" && ` · ${r.facilityName}`}
                      </p>
                    </div>
                    <StatusBadge tone={ORDER_STATUS[status].tone}>{ORDER_STATUS[status].label}</StatusBadge>
                  </div>

                  <table className="w-full text-sm">
                    <caption className="sr-only">Items on {po.poNumber}</caption>
                    <thead className="text-xs text-muted-foreground">
                      <tr className="border-b">
                        <th className="py-1.5 text-left font-medium">Item</th>
                        <th className="py-1.5 text-right font-medium">Ordered</th>
                        {live && <th className="py-1.5 text-right font-medium">Received</th>}
                        <th className="hidden py-1.5 text-right font-medium sm:table-cell">Cost</th>
                      </tr>
                    </thead>
                    <tbody>
                      {r.lines.map((l) => (
                        <tr key={l.itemId} className="border-b last:border-0">
                          <td className="py-1.5 pr-2">{l.name}</td>
                          <td className="py-1.5 text-right font-mono tabular-nums">{l.quantity}</td>
                          {live && <td className={cn("py-1.5 text-right font-mono tabular-nums", l.outstanding > 0 && l.received > 0 && "text-warning-foreground")}>{l.received}</td>}
                          <td className="hidden py-1.5 text-right font-mono tabular-nums sm:table-cell">{formatNaira(l.unitCostKobo * l.quantity)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td colSpan={live ? 3 : 2} className="pt-2 text-right text-xs text-muted-foreground">
                          Total
                        </td>
                        <td className="pt-2 text-right font-mono font-semibold tabular-nums">{formatNaira(po.totalKobo)}</td>
                      </tr>
                    </tfoot>
                  </table>

                  {status === "cancelled" && po.cancelReason && <p className="text-sm text-muted-foreground">Cancelled: {richTextToPlain(po.cancelReason)}</p>}

                  <div className="mt-auto flex flex-wrap gap-2">
                    {status === "draft" && can.sendOrder && (
                      <Button size="sm" onClick={() => run(() => sendPurchaseOrder(po.id))}>
                        <Send aria-hidden /> Send to supplier
                      </Button>
                    )}
                    {live && can.receiveOrder && (
                      <Button size="sm" onClick={() => setReceiving(r)}>
                        <PackagePlus aria-hidden /> Receive goods
                      </Button>
                    )}
                    {(status === "draft" || status === "sent") && can.sendOrder && (
                      <Button size="sm" variant="outline" onClick={() => setCancelling(r)}>
                        Cancel order
                      </Button>
                    )}
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      {scope !== "all" && <PurchaseOrderDialog facilityId={scope} open={creating} onClose={() => setCreating(false)} />}
      <ReceiveGoodsDialog row={receiving} onClose={() => setReceiving(null)} />
      <ReasonDialog
        open={!!cancelling}
        title={`Cancel ${cancelling?.order.poNumber ?? ""}`}
        description="The order stays on record, marked cancelled. Tell the supplier if it was already sent."
        confirmLabel="Cancel order"
        placeholder="For example: supplier cannot deliver before month end"
        onConfirm={(reason) => cancelPurchaseOrder(cancelling!.order.id, { reason })}
        onClose={() => setCancelling(null)}
      />
    </div>
  );
}
