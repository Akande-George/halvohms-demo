import type { LeaveBalance } from "@/lib/data";
import { cn } from "@/lib/utils/cn";
import { LEAVE_TYPE } from "./status-labels";

/** Leave left this year, one bar per type. Pending requests are shown as booked. */
export function LeaveBalances({ balances, compact }: { balances: LeaveBalance[]; compact?: boolean }) {
  // Maternity only matters once used or booked; it otherwise crowds the list
  const shown = balances.filter((b) => b.leaveType !== "maternity" || b.used + b.pending > 0);
  return (
    <ul className={cn("grid gap-3", compact ? "sm:grid-cols-2" : "sm:grid-cols-2 xl:grid-cols-4")}>
      {shown.map((b) => {
        const usedPct = Math.min(100, (b.used / b.entitlement) * 100);
        const pendingPct = Math.min(100 - usedPct, (b.pending / b.entitlement) * 100);
        return (
          <li key={b.leaveType} className="rounded-xl border bg-card p-3">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-sm font-medium">{LEAVE_TYPE[b.leaveType]}</span>
              <span className="text-sm">
                <span className="text-lg font-semibold tabular-nums">{b.left}</span> <span className="text-muted-foreground">of {b.entitlement} days left</span>
              </span>
            </div>
            <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-muted" role="img" aria-label={`${b.used} days taken, ${b.pending} waiting for approval, ${b.left} left`}>
              <span className="bg-primary" style={{ width: `${usedPct}%` }} />
              <span className="bg-primary/35" style={{ width: `${pendingPct}%` }} />
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">
              {b.used} taken{b.pending > 0 ? `, ${b.pending} waiting for approval` : ""}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
