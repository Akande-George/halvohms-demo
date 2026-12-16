"use client";

import { useState } from "react";
import { CalendarOff, TriangleAlert } from "lucide-react";
import { decideLeave, type LeaveRow } from "@/lib/data";
import type { LeaveRequest } from "@/lib/types";
import { useSession } from "@/lib/hooks/use-data";
import { formatDate } from "@/lib/utils/time";
import { cn } from "@/lib/utils/cn";
import { richTextToPlain } from "@/lib/utils/rich-text";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { RichText } from "@/components/ui/rich-text";
import { ReasonDialog } from "../reason-dialog";
import { LEAVE_STATUS, LEAVE_TYPE } from "./status-labels";

type Filter = LeaveRequest["leaveStatus"] | "all";
const FILTERS: Filter[] = ["pending", "approved", "rejected", "all"];

/**
 * Leave requests at the facilities in view. Each card shows the working
 * days, what the person has left of that leave type, and who else in the
 * department is already off then, so HR can decide quickly.
 */
export function LeavePanel({ rows, canDecide, onError }: { rows: LeaveRow[]; canDecide: boolean; onError: (e: Error | null) => void }) {
  const { user } = useSession();
  const [filter, setFilter] = useState<Filter>("pending");
  const [rejecting, setRejecting] = useState<LeaveRow | null>(null);
  const shown = rows.filter((r) => filter === "all" || r.leave.leaveStatus === filter);
  const count = (f: Filter) => (f === "all" ? rows.length : rows.filter((r) => r.leave.leaveStatus === f).length);

  const approve = (id: string) => {
    try {
      decideLeave(id, { approve: true });
      onError(null);
    } catch (e) {
      onError(e as Error);
    }
  };

  return (
    <div className="space-y-3">
      <div role="group" aria-label="Filter leave requests" className="flex flex-wrap gap-1.5">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={filter === f}
            onClick={() => setFilter(f)}
            className={cn("h-8 rounded-full border px-3 text-sm font-medium transition-colors", filter === f ? "border-primary bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:text-foreground")}
          >
            {f === "all" ? "All" : LEAVE_STATUS[f].label} <span className="tabular-nums opacity-80">{count(f)}</span>
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <Card className="py-0 shadow-soft ring-border">
          <EmptyState icon={CalendarOff} title={filter === "pending" ? "No leave requests waiting" : "No leave requests here"} />
        </Card>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {shown.map((r) => {
            const l = r.leave;
            const own = l.practitionerId === user?.id;
            const pending = l.leaveStatus === "pending";
            return (
              <li key={l.id}>
                <Card className={cn("shadow-soft h-full gap-3 p-4 ring-border", pending && canDecide && !own && "ring-primary/50")}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold">{r.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {r.roleLabel}
                        {r.departmentName && ` · ${r.departmentName}`}
                      </p>
                    </div>
                    <StatusBadge tone={LEAVE_STATUS[l.leaveStatus].tone}>{LEAVE_STATUS[l.leaveStatus].label}</StatusBadge>
                  </div>

                  <dl className="grid grid-cols-3 gap-2 rounded-lg bg-muted/50 p-3 text-sm">
                    <div>
                      <dt className="text-xs text-muted-foreground">{LEAVE_TYPE[l.leaveType]} leave</dt>
                      <dd className="font-medium">
                        {formatDate(l.startDate)}
                        {l.endDate !== l.startDate && <> to {formatDate(l.endDate)}</>}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Working days</dt>
                      <dd className="font-medium tabular-nums">{r.days}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">{pending ? "Left if approved" : "Left this year"}</dt>
                      <dd className="font-medium tabular-nums">{r.left} days</dd>
                    </div>
                  </dl>

                  <RichText value={l.reason} className="text-sm" />
                  {pending && r.overlapping.length > 0 && (
                    <p className="flex items-start gap-2 rounded-lg bg-warning-tint px-3 py-2 text-sm text-warning-foreground">
                      <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
                      Also off in {r.departmentName || "the same department"} then: {r.overlapping.join(", ")}.
                    </p>
                  )}
                  {l.leaveStatus === "rejected" && l.decisionNote && (
                    <p className="text-sm text-muted-foreground">
                      Rejected by {r.decidedByName}: {richTextToPlain(l.decisionNote)}
                    </p>
                  )}
                  {l.leaveStatus === "approved" && r.decidedByName && <p className="text-sm text-muted-foreground">Approved by {r.decidedByName}</p>}

                  {pending && canDecide && (
                    <div className="mt-auto flex flex-wrap items-center gap-2">
                      {own ? (
                        <span className="text-xs text-muted-foreground">Someone else must decide your own leave.</span>
                      ) : (
                        <>
                          <Button size="sm" onClick={() => approve(l.id)}>
                            Approve
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => setRejecting(r)}>
                            Reject
                          </Button>
                        </>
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
        title={`Reject leave for ${rejecting?.name ?? ""}`}
        description="They will see your reason on their leave page. The request stays on record."
        confirmLabel="Reject leave"
        placeholder="For example: two nurses already off that week, please pick other dates"
        onConfirm={(note) => decideLeave(rejecting!.leave.id, { approve: false, note })}
        onClose={() => setRejecting(null)}
      />
    </div>
  );
}
