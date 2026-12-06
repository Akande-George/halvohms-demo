"use client";

import { Fragment, useState } from "react";
import { ChevronDown, Package } from "lucide-react";
import { writeOffExpired, type StockLevel } from "@/lib/data";
import { formatDate, lagosDate } from "@/lib/utils/time";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { SearchField } from "@/components/molecules/search-field";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils/cn";

/**
 * Drug stock at the pharmacy: usable quantity against the reorder level,
 * nearest expiry, and expired stock still on the shelf. Open a row to see
 * its batches; expired batches can be written off.
 */
export function StockTable({ levels, canWriteOff, showFacility, facilityNames, onError }: { levels: StockLevel[]; canWriteOff: boolean; showFacility: boolean; facilityNames: Record<string, string>; onError: (e: Error | null) => void }) {
  const [query, setQuery] = useState("");
  const [lowOnly, setLowOnly] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const today = lagosDate();

  const q = query.trim().toLowerCase();
  const rows = levels.filter((l) => (!lowOnly || l.lowStock || l.expiredQuantity > 0) && (!q || l.name.toLowerCase().includes(q)));

  const writeOff = (batchId: string) => {
    try {
      writeOffExpired(batchId);
      onError(null);
    } catch (e) {
      onError(e as Error);
    }
  };

  return (
    <Card className="gap-0 py-0 shadow-soft ring-border">
      <div className="flex flex-wrap items-center gap-4 px-5 py-4">
        <SearchField id="stock-search" value={query} onChange={setQuery} label="Search drugs" placeholder="Search by generic name" className="w-full max-w-sm" />
        <div className="flex items-center gap-2">
          <Switch id="low-only" checked={lowOnly} onCheckedChange={setLowOnly} />
          <Label htmlFor="low-only">Only items needing action</Label>
        </div>
      </div>
      {rows.length === 0 ? (
        <EmptyState icon={Package} title={levels.length === 0 ? "No drugs stocked here" : "Nothing matches"} />
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/60 hover:bg-muted/60">
              <TableHead className="pl-5">Drug</TableHead>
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
            {rows.map((l) => {
              const key = `${l.facilityId}-${l.itemId}`;
              const isOpen = open === key;
              return (
                <Fragment key={key}>
                  <TableRow>
                    <TableCell className="pl-5 font-medium">{l.name}</TableCell>
                    {showFacility && <TableCell className="hidden text-muted-foreground md:table-cell">{facilityNames[l.facilityId]}</TableCell>}
                    <TableCell className={cn("text-right font-mono tabular-nums", l.lowStock && "font-semibold text-destructive-foreground")}>
                      {l.quantity} <span className="font-sans text-xs text-muted-foreground">{l.unit}</span>
                    </TableCell>
                    <TableCell className="hidden text-right font-mono tabular-nums text-muted-foreground sm:table-cell">{l.reorderLevel}</TableCell>
                    <TableCell className="hidden md:table-cell">{l.nearestExpiry ? formatDate(l.nearestExpiry) : "–"}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1.5">
                        {l.quantity === 0 ? <StatusBadge tone="danger">Out of stock</StatusBadge> : l.lowStock && <StatusBadge tone="danger">Low stock</StatusBadge>}
                        {l.expiringSoon && <StatusBadge tone="warn">Expires within 90 days</StatusBadge>}
                        {l.expiredQuantity > 0 && <StatusBadge tone="warn">{l.expiredQuantity} expired on shelf</StatusBadge>}
                        {!l.lowStock && !l.expiringSoon && l.expiredQuantity === 0 && <StatusBadge tone="ok">OK</StatusBadge>}
                      </div>
                    </TableCell>
                    <TableCell className="pr-5">
                      <Button variant="ghost" size="icon-sm" aria-expanded={isOpen} aria-label={`${isOpen ? "Hide" : "Show"} batches for ${l.name}`} onClick={() => setOpen(isOpen ? null : key)}>
                        <ChevronDown aria-hidden className={cn("transition-transform", isOpen && "rotate-180")} />
                      </Button>
                    </TableCell>
                  </TableRow>
                  {isOpen && (
                    <TableRow className="bg-muted/30 hover:bg-muted/30">
                      <TableCell colSpan={showFacility ? 7 : 6} className="px-5 py-3">
                        <ul className="space-y-1.5 text-sm">
                          {l.batches.map((b) => {
                            const expired = !!b.expiryDate && b.expiryDate <= today;
                            return (
                              <li key={b.id} className="flex flex-wrap items-center gap-x-4 gap-y-1">
                                <span className="w-32 font-mono">{b.batchNumber}</span>
                                <span className={cn("w-40", expired ? "font-medium text-destructive-foreground" : "text-muted-foreground")}>
                                  {expired ? "Expired" : "Expires"} {formatDate(b.expiryDate)}
                                </span>
                                <span className="w-20 font-mono tabular-nums">× {b.quantity}</span>
                                <span className="text-xs text-muted-foreground">{b.supplier}</span>
                                {expired && b.quantity > 0 && canWriteOff && (
                                  <Button size="sm" variant="outline" onClick={() => writeOff(b.id)}>
                                    Write off
                                  </Button>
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
    </Card>
  );
}
