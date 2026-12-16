"use client";

import { useState } from "react";
import { ArrowRight, Plus, Truck } from "lucide-react";
import { dispatchTransfer, receiveTransfer, rejectTransfer, type InventoryDesk, type TransferRow } from "@/lib/data";
import { formatDate, formatDateTime } from "@/lib/utils/time";
import { richTextToPlain } from "@/lib/utils/rich-text";
import { EmptyState } from "@/components/molecules/empty-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { RichText } from "@/components/ui/rich-text";
import { ReasonDialog } from "../reason-dialog";
import { RequestCard } from "./request-card";
import { TRANSFER_STATUS } from "./status-labels";
import { TransferDialog } from "./transfer-dialog";

/**
 * Stock moving between facilities in the group. The receiving store asks,
 * the sending store dispatches (stock leaves there), and the receiver signs
 * for it (the same batches, with their expiry dates, arrive).
 */
export function TransfersPanel({ rows, can, scope, onError }: { rows: TransferRow[]; can: InventoryDesk["can"]; scope: string; onError: (e: Error | null) => void }) {
  const [creating, setCreating] = useState(false);
  const [rejecting, setRejecting] = useState<TransferRow | null>(null);

  const run = (action: () => void) => {
    try {
      action();
      onError(null);
    } catch (e) {
      onError(e as Error);
    }
  };
  const toDispatch = (r: TransferRow) => can.dispatchTransfer && r.transfer.transferStatus === "requested" && r.direction !== "incoming";
  const toReceive = (r: TransferRow) => can.receiveTransfer && r.transfer.transferStatus === "in-transit" && r.direction !== "outgoing";
  const sorted = [...rows].sort((a, b) => Number(toDispatch(b) || toReceive(b)) - Number(toDispatch(a) || toReceive(a)));

  return (
    <div className="space-y-3">
      {can.requestTransfer && (
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => setCreating(true)} disabled={scope === "all"}>
            <Plus aria-hidden /> Ask another facility
          </Button>
          {scope === "all" && <span className="text-sm text-muted-foreground">Choose the facility that needs the stock in the top bar.</span>}
        </div>
      )}

      {sorted.length === 0 ? (
        <Card className="py-0 shadow-soft ring-border">
          <EmptyState icon={Truck} title="No transfers yet">
            When one facility runs short, it can ask another in the group to send stock.
          </EmptyState>
        </Card>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {sorted.map((r) => {
            const t = r.transfer;
            const status = t.transferStatus;
            const dispatch = toDispatch(r);
            return (
              <li key={t.id}>
                <RequestCard
                  number={t.transferNumber}
                  status={TRANSFER_STATUS[status]}
                  title={
                    <span className="inline-flex flex-wrap items-center gap-1.5">
                      {r.fromName} <ArrowRight aria-label="to" className="size-4 text-muted-foreground" /> {r.toName}
                    </span>
                  }
                  meta={`Asked by ${r.requestedByName || "the store"} · ${formatDateTime(t.createdAt)}`}
                  lines={r.lines}
                  // The sender's stock matters until it is dispatched
                  showStock={status === "requested" && r.direction !== "incoming"}
                  highlight={dispatch || toReceive(r)}
                  note={
                    status === "rejected"
                      ? `Rejected: ${richTextToPlain(t.rejectReason)}`
                      : status === "in-transit" && t.dispatchedBatches
                        ? `Sent ${formatDateTime(t.dispatchedAt)}: ${t.dispatchedBatches.map((b) => `batch ${b.batchNumber}${b.expiryDate ? ` (exp. ${formatDate(b.expiryDate)})` : ""}`).join(", ")}`
                        : status === "received"
                          ? `Received ${formatDateTime(t.receivedAt ?? t.updatedAt)}`
                          : t.note && <RichText value={t.note} />
                  }
                  actions={
                    <>
                      {dispatch && (
                        <>
                          <Button size="sm" disabled={!r.canFill} onClick={() => run(() => dispatchTransfer(t.id))}>
                            <Truck aria-hidden /> Dispatch
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => setRejecting(r)}>
                            Reject
                          </Button>
                          {!r.canFill && <span className="self-center text-xs text-muted-foreground">Not enough stock here to send.</span>}
                        </>
                      )}
                      {toReceive(r) && (
                        <Button size="sm" onClick={() => run(() => receiveTransfer(t.id))}>
                          Sign for delivery
                        </Button>
                      )}
                      {status === "requested" && r.direction === "incoming" && <span className="text-xs text-muted-foreground">Waiting for {r.fromName} to dispatch.</span>}
                      {status === "in-transit" && r.direction === "outgoing" && <span className="text-xs text-muted-foreground">Waiting for {r.toName} to sign for it.</span>}
                    </>
                  }
                />
              </li>
            );
          })}
        </ul>
      )}

      {scope !== "all" && <TransferDialog facilityId={scope} open={creating} onClose={() => setCreating(false)} />}
      <ReasonDialog
        open={!!rejecting}
        title={`Reject ${rejecting?.transfer.transferNumber ?? ""}`}
        description={`${rejecting?.toName ?? "The other facility"} will see your reason.`}
        confirmLabel="Reject transfer"
        placeholder="For example: we are low on this ourselves"
        onConfirm={(reason) => rejectTransfer(rejecting!.transfer.id, { reason })}
        onClose={() => setRejecting(null)}
      />
    </div>
  );
}
