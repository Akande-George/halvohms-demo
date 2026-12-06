"use client";

import { useState } from "react";
import { ArrowLeftRight } from "lucide-react";
import type { MovementRow } from "@/lib/data";
import type { StockMovementType } from "@/lib/types";
import { formatDateTime } from "@/lib/utils/time";
import { cn } from "@/lib/utils/cn";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { SearchField } from "@/components/molecules/search-field";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { MOVEMENT_TYPE } from "./status-labels";

type Group = "all" | "in" | "out" | "corrections";
const GROUPS: { value: Group; label: string; types: StockMovementType[] }[] = [
  { value: "all", label: "All", types: [] },
  { value: "in", label: "Coming in", types: ["receive", "transfer-in"] },
  { value: "out", label: "Going out", types: ["dispense", "issue", "transfer-out"] },
  { value: "corrections", label: "Counts and write-offs", types: ["adjust", "expire"] },
];

/**
 * The stock ledger: every time stock went up or down, with the batch, the
 * reason (order, requisition, prescription, transfer) and who did it.
 */
export function MovementsPanel({ rows, showFacility }: { rows: MovementRow[]; showFacility: boolean }) {
  const [group, setGroup] = useState<Group>("all");
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const types = GROUPS.find((g) => g.value === group)!.types;
  const shown = rows
    .filter((m) => types.length === 0 || types.includes(m.movementType))
    .filter((m) => !q || m.name.toLowerCase().includes(q) || (m.reference ?? "").toLowerCase().includes(q) || m.batchNumber.toLowerCase().includes(q));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <div role="group" aria-label="Filter movements" className="flex flex-wrap gap-1.5">
          {GROUPS.map((g) => (
            <button
              key={g.value}
              type="button"
              aria-pressed={group === g.value}
              onClick={() => setGroup(g.value)}
              className={cn("h-8 rounded-full border px-3 text-sm font-medium transition-colors", group === g.value ? "border-primary bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:text-foreground")}
            >
              {g.label}
            </button>
          ))}
        </div>
        <SearchField value={query} onChange={setQuery} label="Search movements" placeholder="Item, batch or reference" className="w-full max-w-xs" />
      </div>

      <Card className="py-0 shadow-soft ring-border">
        {shown.length === 0 ? (
          <EmptyState icon={ArrowLeftRight} title={rows.length === 0 ? "No stock movements yet" : "Nothing matches"} />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/60 hover:bg-muted/60">
                <TableHead className="pl-5">When</TableHead>
                <TableHead>Item</TableHead>
                <TableHead>Movement</TableHead>
                <TableHead className="text-right">Quantity</TableHead>
                <TableHead className="hidden md:table-cell">Batch</TableHead>
                <TableHead className="hidden lg:table-cell">Reference</TableHead>
                <TableHead className="hidden pr-5 xl:table-cell">{showFacility ? "Facility" : "By"}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((m) => (
                <TableRow key={m.id}>
                  <TableCell className="pl-5 text-muted-foreground tabular-nums">{formatDateTime(m.at)}</TableCell>
                  <TableCell className="font-medium whitespace-normal">{m.name}</TableCell>
                  <TableCell>
                    <StatusBadge tone={MOVEMENT_TYPE[m.movementType].tone}>{MOVEMENT_TYPE[m.movementType].label}</StatusBadge>
                  </TableCell>
                  <TableCell className={cn("text-right font-mono tabular-nums", m.quantity > 0 ? "text-success-foreground" : "text-foreground")}>
                    {m.quantity > 0 ? "+" : "−"}
                    {Math.abs(m.quantity)}
                  </TableCell>
                  <TableCell className="hidden font-mono text-xs md:table-cell">{m.batchNumber}</TableCell>
                  <TableCell className="hidden max-w-56 truncate text-muted-foreground lg:table-cell" title={m.reference}>
                    {m.reference}
                  </TableCell>
                  <TableCell className="hidden pr-5 text-muted-foreground xl:table-cell">{showFacility ? m.facilityName : m.byName}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
      {rows.length >= 200 && <p className="text-xs text-muted-foreground">Showing the latest 200 movements.</p>}
    </div>
  );
}
