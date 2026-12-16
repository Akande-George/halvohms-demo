"use client";

import { useState } from "react";
import { ClipboardList, Plus } from "lucide-react";
import { decideRequisition, issueRequisition, type InventoryDesk, type RequisitionRow } from "@/lib/data";
import { useSession } from "@/lib/hooks/use-data";
import { formatDateTime } from "@/lib/utils/time";
import { richTextToPlain } from "@/lib/utils/rich-text";
import { EmptyState } from "@/components/molecules/empty-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { RichText } from "@/components/ui/rich-text";
import { ReasonDialog } from "../reason-dialog";
import { RequestCard } from "./request-card";
import { RequisitionDialog } from "./requisition-dialog";
import { REQUISITION_STATUS } from "./status-labels";

/**
 * Requisitions: wards ask the store; the store approves (or rejects with a
 * reason) and then issues, which takes the items out of stock.
 */
export function RequisitionsPanel({ rows, can, scope, onError }: { rows: RequisitionRow[]; can: InventoryDesk["can"]; scope: string; onError: (e: Error | null) => void }) {
  const { user } = useSession();
  const [creating, setCreating] = useState(false);
  const [rejecting, setRejecting] = useState<RequisitionRow | null>(null);

  const run = (action: () => void) => {
    try {
      action();
      onError(null);
    } catch (e) {
      onError(e as Error);
    }
  };
  // The store's turn: approve new ones (not your own), issue approved ones
  const needsMe = (r: RequisitionRow) =>
    (r.canDecide && r.requisition.requisitionStatus === "submitted" && r.requisition.requestedBy !== user?.id) || (can.issue && r.requisition.requisitionStatus === "approved");
  const sorted = [...rows].sort((a, b) => Number(needsMe(b)) - Number(needsMe(a)));

  return (
    <div className="space-y-3">
      {can.requisition && (
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => setCreating(true)} disabled={scope === "all"}>
            <Plus aria-hidden /> New requisition
          </Button>
          {scope === "all" && <span className="text-sm text-muted-foreground">Choose a facility in the top bar to raise a requisition.</span>}
        </div>
      )}

      {sorted.length === 0 ? (
        <Card className="py-0 shadow-soft ring-border">
          <EmptyState icon={ClipboardList} title="No requisitions yet">
            Wards and departments ask the store for supplies here.
          </EmptyState>
        </Card>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {sorted.map((r) => {
            const req = r.requisition;
            const status = req.requisitionStatus;
            const own = req.requestedBy === user?.id;
            return (
              <li key={req.id}>
                <RequestCard
                  number={req.requisitionNumber}
                  status={REQUISITION_STATUS[status]}
                  title={r.departmentName}
                  meta={`${r.requestedByName} · ${formatDateTime(req.createdAt)}${scope === "all" ? ` · ${r.facilityName}` : ""}`}
                  lines={r.lines}
                  showStock={status === "submitted" || status === "approved"}
                  highlight={needsMe(r)}
                  note={
                    status === "rejected" ? (
                      <>Rejected by {r.decidedByName}: {richTextToPlain(req.decisionNote)}</>
                    ) : status === "issued" ? (
                      `Issued ${formatDateTime(req.issuedAt ?? req.updatedAt)}`
                    ) : (
                      req.note && <RichText value={req.note} />
                    )
                  }
                  actions={
                    <>
                      {status === "submitted" && r.canDecide && !own && (
                        <>
                          <Button size="sm" onClick={() => run(() => decideRequisition(req.id, { approve: true }))}>
                            Approve
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => setRejecting(r)}>
                            Reject
                          </Button>
                        </>
                      )}
                      {status === "submitted" && r.canDecide && own && <span className="text-xs text-muted-foreground">Another store officer must approve your own request.</span>}
                      {status === "approved" && can.issue && (
                        <>
                          <Button size="sm" disabled={!r.canFill} onClick={() => run(() => issueRequisition(req.id))}>
                            Issue items
                          </Button>
                          {!r.canFill && <span className="self-center text-xs text-muted-foreground">Not enough stock. Order more or ask another facility.</span>}
                        </>
                      )}
                    </>
                  }
                />
              </li>
            );
          })}
        </ul>
      )}

      {scope !== "all" && <RequisitionDialog facilityId={scope} open={creating} onClose={() => setCreating(false)} />}
      <ReasonDialog
        open={!!rejecting}
        title={`Reject ${rejecting?.requisition.requisitionNumber ?? ""}`}
        description="The ward will see your reason. The requisition stays on record."
        confirmLabel="Reject requisition"
        placeholder="For example: already issued on REQ-00302"
        onConfirm={(reason) => decideRequisition(rejecting!.requisition.id, { approve: false, reason })}
        onClose={() => setRejecting(null)}
      />
    </div>
  );
}
