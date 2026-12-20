import type { ReactNode } from "react";
import type { BloodUnitRow } from "@/lib/data";
import { formatDate, formatDateTime } from "@/lib/utils/time";
import { CodeChip } from "@/components/atoms/code-chip";
import { StatusBadge } from "@/components/atoms/status-badge";
import { cn } from "@/lib/utils/cn";

/** When the unit expires, as a badge: expired, expires soon, or the date. */
function ExpiryBadge({ row }: { row: BloodUnitRow }) {
  if (row.expired) return <StatusBadge tone="danger">Expired {formatDate(row.unit.expiresAt)}</StatusBadge>;
  if (row.expiresSoon) return <StatusBadge tone="warn">Expires {row.daysLeft === 0 ? "today" : `in ${row.daysLeft} day${row.daysLeft === 1 ? "" : "s"}`}</StatusBadge>;
  return <span className="text-xs text-muted-foreground">Expires {formatDate(row.unit.expiresAt)}</span>;
}

/** What happened to the unit, for the reserved and history lists. */
function StatusLine({ row }: { row: BloodUnitRow }) {
  const { unit } = row;
  if (unit.unitStatus === "reserved" && unit.reservation)
    return (
      <p className={cn("text-xs", row.reservationLapsed ? "font-medium text-destructive-foreground" : "text-muted-foreground")}>
        Crossmatched for {row.patient?.name ?? "a patient"} {row.patient?.mrn && `(${row.patient.mrn})`} · {row.reservationLapsed ? "crossmatch over 72 hours old" : `valid until ${formatDateTime(unit.reservation.expiresAt)}`}
      </p>
    );
  if (unit.unitStatus === "issued" && unit.issue)
    return (
      <p className="text-xs text-muted-foreground">
        Issued {formatDateTime(unit.issue.at)} for {row.patient?.name}, collected by {unit.issue.collectedBy}
      </p>
    );
  if (unit.unitStatus === "discarded" && unit.discard)
    return (
      <p className="text-xs text-muted-foreground">
        Discarded {formatDateTime(unit.discard.at)}: {unit.discard.reason}
      </p>
    );
  return null;
}

/** One bag: its group, number, component, expiry and where it came from, with the next step's buttons. */
export function BloodUnitListRow({ row, actions }: { row: BloodUnitRow; actions?: ReactNode }) {
  const { unit } = row;
  const from = unit.source === "donation" ? `Donated by ${unit.donor?.name}${unit.donor?.kind === "family-replacement" ? " (family replacement)" : ""}` : unit.supplier;
  return (
    <li className={cn("flex flex-col gap-3 px-5 py-3 lg:flex-row lg:items-center", row.expired && "bg-destructive-tint/50")}>
      <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl bg-destructive-tint text-base font-bold text-destructive-foreground">
        {unit.bloodGroup}
      </span>
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="flex flex-wrap items-center gap-2 font-medium">
          <span>
            <span className="sr-only">{unit.bloodGroup} </span>
            {row.componentName}
          </span>
          <CodeChip>{unit.unitNumber}</CodeChip>
          <span className="text-xs text-muted-foreground">{unit.volumeMl} mL</span>
          <ExpiryBadge row={row} />
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {from} · collected {formatDate(unit.collectedAt)}
        </p>
        <StatusLine row={row} />
      </div>
      {actions && <div className="flex flex-wrap gap-2 lg:justify-end">{actions}</div>}
    </li>
  );
}
