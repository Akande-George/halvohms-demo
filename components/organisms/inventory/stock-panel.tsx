"use client";

import { Fragment, useState } from "react";
import { ChevronDown, Package } from "lucide-react";
import { writeOffExpiredStock, type StockRow } from "@/lib/data";
import type { StockBatch } from "@/lib/types";
import { formatDate, lagosDate } from "@/lib/utils/time";
import { cn } from "@/lib/utils/cn";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { SearchField } from "@/components/molecules/search-field";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CATEGORY_LABEL } from "./status-labels";
import { StockCountDialog } from "./stock-count-dialog";

type Kind = "all" | "drug" | "item";
const KINDS: { value: Kind; label: string }[] = [
  { value: "all", label: "Everything" },
  { value: "drug", label: "Drugs" },
  { value: "item", label: "Supplies" },
];

/**
 * Every stocked item: usable quantity against the reorder level, nearest
 * expiry and expired stock still on the shelf. Open a row to see its batches;
 * the store can correct a count or write off an expired batch.
 */
export function StockPanel({ rows, canAdjust, showFacility, onError }: { rows: StockRow[]; canAdjust: boolean; showFacility: boolean; onError: (e: Error | null) => void }) {
  const [kind, setKind] = useState<Kind>("all");
  const [actionOnly, setActionOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [counting, setCounting] = useState<{ batch: StockBatch; name: string } | null>(null);
  const today = lagosDate();

  const q = query.trim().toLowerCase();
  const shown = rows
    .filter((r) => kind === "all" || r.itemType === kind)
    .filter((r) => !actionOnly || r.lowStock || r.expiringSoon || r.expiredQuantity > 0)
    .filter((r) => !q || r.name.toLowerCase().includes(q));

  const writeOff = (batchId: string) => {
    try {
      writeOffExpiredStock(batchId);
      onError(null);
    } catch (e) {
      onError(e as Error);
    }
  };

  return (
    <Card className="gap-0 py-0 shadow-soft ring-border">
      <div className="flex flex-wrap items-center gap-3 px-5 py-4">
        <div role="group" aria-label="Show" className="flex gap-1.5">
          {KINDS.map((k) => (
            <button
              key={k.value}
              type="button"
              aria-pressed={kind === k.value}
              onClick={() => setKind(k.value)}
              className={cn("h-8 rounded-full border px-3 text-sm font-medium transition-colors", kind === k.value ? "border-primary bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:text-foreground")}
            >
              {k.label}
            </button>
          ))}
        </div>
        <SearchField id="inv-search" value={query} onChange={setQuery} label="Search stock" placeholder="Search by name" className="w-full max-w-xs" />
        <div className="flex items-center gap-2">
          <Switch id="inv-action" checked={actionOnly} onCheckedChange={setActionOnly} />
          <Label htmlFor="inv-action">Only items needing action</Label>
        </div>
      </div>

      {shown.length === 0 ? (
        <EmptyState icon={Package} title={rows.length === 0 ? "Nothing is stocked here yet" : "Nothing matches"}>
          {rows.length > 0 && "Try another filter or search."}
        </EmptyState>
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/60 hover:bg-muted/60">
              <TableHead className="pl-5">Item</TableHead>
              <TableHead className="hidden lg:table-cell">Type</TableHead>
              {showFacility && <TableHead className="hidden md:table-cell">Facility</TableHead>}
              <TableHead className="text-right">In stock</TableHead>
              <TableHead className="hidden text-right sm:table-cell">Reorder at</TableHead>
              <TableHead className="hidden md:table-cell">Nearest expiry</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="w-12 pr-5">
                <span className="sr-only">Batches</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((r) => {
              const key = `${r.facilityId}-${r.itemId}`;
              const isOpen = open === key;
              return (
                <Fragment key={key}>
                  <TableRow>
                    <TableCell className="pl-5 font-medium whitespace-normal">{r.name}</TableCell>
                    <TableCell className="hidden text-muted-foreground lg:table-cell">{CATEGORY_LABEL[r.category] ?? r.category}</TableCell>
                    {showFacility && <TableCell className="hidden text-muted-foreground md:table-cell">{r.facilityName}</TableCell>}
                    <TableCell className={cn("text-right font-mono tabular-nums", r.lowStock && "font-semibold text-destructive-foreground")}>
                      {r.quantity} <span className="block font-sans text-xs font-normal text-muted-foreground">{r.unit}</span>
                    </TableCell>
                    <TableCell className="hidden text-right font-mono tabular-nums text-muted-foreground sm:table-cell">{r.reorderLevel}</TableCell>
                    <TableCell className="hidden md:table-cell">{r.nearestExpiry ? formatDate(r.nearestExpiry) : "–"}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1.5">
                        {r.quantity === 0 ? <StatusBadge tone="danger">Out of stock</StatusBadge> : r.lowStock && <StatusBadge tone="danger">Low stock</StatusBadge>}
                        {r.expiringSoon && <StatusBadge tone="warn">Expires within 90 days</StatusBadge>}
                        {r.expiredQuantity > 0 && <StatusBadge tone="warn">{r.expiredQuantity} expired on shelf</StatusBadge>}
                        {!r.lowStock && !r.expiringSoon && r.expiredQuantity === 0 && <StatusBadge tone="ok">OK</StatusBadge>}
                      </div>
                    </TableCell>
                    <TableCell className="pr-5">
                      <Button variant="ghost" size="icon-sm" aria-expanded={isOpen} aria-label={`${isOpen ? "Hide" : "Show"} batches for ${r.name}`} onClick={() => setOpen(isOpen ? null : key)}>
                        <ChevronDown aria-hidden className={cn("transition-transform", isOpen && "rotate-180")} />
                      </Button>
                    </TableCell>
                  </TableRow>
                  {isOpen && (
                    <TableRow className="bg-muted/30 hover:bg-muted/30">
                      <TableCell colSpan={showFacility ? 8 : 7} className="px-5 py-3 whitespace-normal">
                        <ul className="space-y-2 text-sm">
                          {r.batches.map((b) => {
                            const expired = !!b.expiryDate && b.expiryDate <= today;
                            return (
                              <li key={b.id} className="flex flex-wrap items-center gap-x-4 gap-y-1">
                                <span className="w-36 font-mono">{b.batchNumber}</span>
                                <span className={cn("w-40", expired ? "font-medium text-destructive-foreground" : "text-muted-foreground")}>
                                  {b.expiryDate ? `${expired ? "Expired" : "Expires"} ${formatDate(b.expiryDate)}` : "No expiry"}
                                </span>
                                <span className="w-20 font-mono tabular-nums">× {b.quantity}</span>
                                <span className="min-w-0 flex-1 text-xs text-muted-foreground">{b.supplier}</span>
                                {canAdjust && (
                                  <span className="flex gap-2">
                                    <Button size="sm" variant="outline" onClick={() => setCounting({ batch: b, name: r.name })}>
                                      Count
                                    </Button>
                                    {expired && b.quantity > 0 && (
                                      <Button size="sm" variant="outline" onClick={() => writeOff(b.id)}>
                                        Write off
                                      </Button>
                                    )}
                                  </span>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      </TableCell>
                    </TableRow>
                  )}
                </Fragment>
              );
            })}
          </TableBody>
        </Table>
      )}
      <StockCountDialog batch={counting?.batch ?? null} itemName={counting?.name ?? ""} onClose={() => setCounting(null)} />
    </Card>
  );
}
