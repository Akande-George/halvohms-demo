"use client";

import { useState } from "react";
import { ArrowRight, OctagonX, Repeat, TriangleAlert } from "lucide-react";
import { cancelSwap, decideSwap, respondToSwap, type SwapRow } from "@/lib/data";
import { formatDate } from "@/lib/utils/time";
import { cn } from "@/lib/utils/cn";
import { richTextToPlain } from "@/lib/utils/rich-text";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { RichText } from "@/components/ui/rich-text";
import { ReasonDialog } from "../reason-dialog";
import { SWAP_STATUS } from "./status-labels";

type Filter = "open" | "all";

/**
 * Shift swaps. The colleague answers first; the roster manager then
 * approves (the shift moves) or rejects with a reason. Warnings show what
 * taking the shift would mean for the colleague.
 */
export function SwapsPanel({ rows, onError }: { rows: SwapRow[]; onError: (e: Error | null) => void }) {
  const [filter, setFilter] = useState<Filter>("open");
  const [rejecting, setRejecting] = useState<SwapRow | null>(null);
  const isOpen = (r: SwapRow) => r.swap.swapStatus === "pending" || r.swap.swapStatus === "accepted";
  const shown = rows.filter((r) => filter === "all" || isOpen(r));
  const run = (action: () => unknown) => {
    try {
      action();
      onError(null);
    } catch (e) {
      onError(e as Error);
    }
  };

  return (
    <div className="space-y-3">
      <div role="group" aria-label="Filter swaps" className="flex flex-wrap gap-1.5">
        {(["open", "all"] as const).map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={filter === f}
            onClick={() => setFilter(f)}
            className={cn("h-8 rounded-full border px-3 text-sm font-medium transition-colors", filter === f ? "border-primary bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:text-foreground")}
          >
            {f === "open" ? "Open" : "All"} <span className="tabular-nums opacity-80">{f === "open" ? rows.filter(isOpen).length : rows.length}</span>
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <Card className="py-0 shadow-soft ring-border">
          <EmptyState icon={Repeat} title={filter === "open" ? "No swaps waiting" : "No swap requests yet"} />
        </Card>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {shown.map((r) => {
            const s = r.swap;
            const actionable = r.can.respond || r.can.decide;
            return (
              <li key={s.id}>
                <Card className={cn("shadow-soft h-full gap-3 p-4 ring-border", actionable && "ring-primary/50")}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="flex flex-wrap items-center gap-1.5 font-semibold">
                      {r.fromName} <ArrowRight aria-label="to" className="size-4 text-muted-foreground" /> {r.toName}
                    </p>
                    <StatusBadge tone={SWAP_STATUS[s.swapStatus].tone}>{SWAP_STATUS[s.swapStatus].label}</StatusBadge>
                  </div>
                  <p className="rounded-lg bg-muted/50 px-3 py-2 text-sm">
                    <span className="font-medium">{r.shift ? formatDate(r.shift.date) : "Shift removed"}</span>
                    {r.shift && ` · ${r.shiftLabel}`}
                    {r.departmentName && <span className="block text-xs text-muted-foreground">{r.departmentName}</span>}
                  </p>
                  <RichText value={s.reason} className="text-sm" />
                  {r.conflicts.map((c, i) => (
                    <p key={i} className={c.severity === "block" ? "flex items-start gap-2 rounded-lg bg-destructive-tint px-3 py-2 text-sm text-destructive-foreground" : "flex items-start gap-2 rounded-lg bg-warning-tint px-3 py-2 text-sm text-warning-foreground"}>
                      {c.severity === "block" ? <OctagonX aria-hidden className="mt-0.5 size-4 shrink-0" /> : <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />}
                      {c.message}
                    </p>
                  ))}
                  {s.swapStatus === "rejected" && s.decisionNote && (
                    <p className="text-sm text-muted-foreground">
                      Rejected by {r.decidedByName}: {richTextToPlain(s.decisionNote)}
                    </p>
                  )}
                  {s.swapStatus === "approved" && r.decidedByName && <p className="text-sm text-muted-foreground">Approved by {r.decidedByName}. The shift is now on {r.toName}’s roster.</p>}

                  {(r.can.respond || r.can.cancel || r.can.decide) && (
                    <div className="mt-auto flex flex-wrap gap-2">
                      {r.can.respond && (
                        <>
                          <Button size="sm" onClick={() => run(() => respondToSwap(s.id, true))}>
                            Accept
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => run(() => respondToSwap(s.id, false))}>
                            Decline
                          </Button>
                        </>
                      )}
                      {r.can.decide && (
                        <>
                          <Button size="sm" onClick={() => run(() => decideSwap(s.id, { approve: true }))}>
                            Approve swap
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => setRejecting(r)}>
                            Reject
                          </Button>
                        </>
                      )}
                      {r.can.cancel && (
                        <Button size="sm" variant="ghost" onClick={() => run(() => cancelSwap(s.id))}>
                          Cancel request
                        </Button>
                      )}
                    </div>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      <ReasonDialog
        open={!!rejecting}
        title="Reject this swap"
        description="Both staff members will see your reason. The shift stays where it is."
        confirmLabel="Reject swap"
        placeholder="For example: the ward is short of senior nurses that night"
        onConfirm={(note) => decideSwap(rejecting!.swap.id, { approve: false, note })}
        onClose={() => setRejecting(null)}
      />
    </div>
  );
}
