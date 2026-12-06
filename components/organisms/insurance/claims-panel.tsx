"use client";

import Link from "next/link";
import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import type { ClaimRow } from "@/lib/data";
import type { ClaimStatus } from "@/lib/types";
import { formatNaira } from "@/lib/utils/money";
import { formatDate } from "@/lib/utils/time";
import { cn } from "@/lib/utils/cn";
import { CodeChip } from "@/components/atoms/code-chip";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { SearchField } from "@/components/molecules/search-field";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CLAIM_STATUS } from "../patients/chart/status-labels";

const FILTERS: (ClaimStatus | "all")[] = ["all", "draft", "submitted", "queried", "approved", "rejected", "paid"];

/** Every claim, filtered by where it is in its life: draft → submitted → queried / approved / rejected → paid. */
export function ClaimsPanel({ rows, isPayer }: { rows: ClaimRow[]; isPayer: boolean }) {
  // HMO reps start on the claims waiting for them; the hospital on everything
  const [filter, setFilter] = useState<ClaimStatus | "all">(isPayer ? "submitted" : "all");
  const [search, setSearch] = useState("");
  const q = search.trim().toLowerCase();
  const shown = rows
    .filter((r) => filter === "all" || r.claim.claimStatus === filter)
    .filter((r) => !q || r.patient.name.toLowerCase().includes(q) || r.claim.claimNumber.toLowerCase().includes(q) || (r.patient.mrn ?? "").toLowerCase().includes(q));
  const count = (f: ClaimStatus | "all") => (f === "all" ? rows.length : rows.filter((r) => r.claim.claimStatus === f).length);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <div role="group" aria-label="Filter claims by status" className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
              className={cn(
                "h-8 rounded-full border px-3 text-sm font-medium transition-colors",
                filter === f ? "border-primary bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              {f === "all" ? "All" : CLAIM_STATUS[f].label} <span className="tabular-nums opacity-80">{count(f)}</span>
            </button>
          ))}
        </div>
        <SearchField value={search} onChange={setSearch} label="Search claims" placeholder="Patient, MRN or claim number" className="w-full max-w-xs" />
      </div>

      <Card className="py-0 shadow-soft ring-border">
        {shown.length === 0 ? (
          <EmptyState icon={ShieldCheck} title={q ? "No claims match your search" : filter === "all" ? "No claims yet" : `No ${CLAIM_STATUS[filter].label.toLowerCase()} claims`} />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/60 hover:bg-muted/60">
                <TableHead className="pl-5">Claim</TableHead>
                <TableHead>Patient</TableHead>
                <TableHead className="hidden md:table-cell">{isPayer ? "Hospital" : "HMO"}</TableHead>
                <TableHead className="text-right">Claimed</TableHead>
                <TableHead className="hidden text-right lg:table-cell">Approved</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="pr-5 text-right">
                  <span className="sr-only">Open</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((r) => {
                const status = CLAIM_STATUS[r.claim.claimStatus];
                const toReview = isPayer && r.claim.claimStatus === "submitted";
                return (
                  <TableRow key={r.claim.id}>
                    <TableCell className="pl-5">
                      <CodeChip>{r.claim.claimNumber}</CodeChip>
                      <span className="mt-0.5 block text-xs text-muted-foreground">{formatDate(r.claim.createdAt)}</span>
                    </TableCell>
                    <TableCell>
                      <span className="font-medium">{r.patient.name}</span>
                      {r.patient.mrn && <span className="block font-mono text-xs text-muted-foreground">{r.patient.mrn}</span>}
                    </TableCell>
                    <TableCell className="hidden md:table-cell">{isPayer ? r.facilityName : r.payerName}</TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">{formatNaira(r.claim.totalKobo)}</TableCell>
                    <TableCell className="hidden text-right tabular-nums lg:table-cell">{r.approvedKobo > 0 ? formatNaira(r.approvedKobo) : <span className="text-muted-foreground">–</span>}</TableCell>
                    <TableCell>
                      <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
                      {r.claim.claimStatus === "submitted" && r.waitingDays > 0 && (
                        <span className="mt-0.5 block text-xs text-muted-foreground">
                          {r.waitingDays} day{r.waitingDays === 1 ? "" : "s"} waiting
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="pr-5 text-right">
                      <Button size="sm" variant={toReview ? "default" : "outline"} asChild>
                        <Link href={`/insurance/claims/${r.claim.id}`}>{toReview ? "Review" : "Open"}</Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
