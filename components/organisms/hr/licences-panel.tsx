"use client";

import Link from "next/link";
import { useState } from "react";
import { BadgeCheck } from "lucide-react";
import type { StaffRow } from "@/lib/data";
import { formatDate } from "@/lib/utils/time";
import { CodeChip } from "@/components/atoms/code-chip";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { LicenceDialog } from "./licence-dialog";
import { LICENCE_STATE, licenceWhen } from "./status-labels";

/**
 * Practising licences (MDCN, NMCN, PCN, MLSCN, RRBN). Expired ones first,
 * then those expiring within 90 days. A clinician with an expired licence
 * should not be rostered.
 */
export function LicencesPanel({ rows, canRenew }: { rows: StaffRow[]; canRenew: boolean }) {
  const [renewing, setRenewing] = useState<StaffRow | null>(null);
  const [all, setAll] = useState(false);
  const licensed = rows
    .filter((r) => r.licenceState !== "none" && r.practitioner.employmentStatus !== "exited")
    .sort((a, b) => (a.licenceDaysLeft ?? -9999) - (b.licenceDaysLeft ?? -9999));
  const shown = all ? licensed : licensed.filter((r) => r.licenceState !== "ok");

  return (
    <Card className="gap-0 py-0 shadow-soft ring-border">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <p className="text-sm text-muted-foreground">Alerts start 90 days before a licence expires.</p>
        <div className="flex items-center gap-2">
          <Switch id="lic-all" checked={all} onCheckedChange={setAll} />
          <Label htmlFor="lic-all">Show valid licences too</Label>
        </div>
      </div>
      {shown.length === 0 ? (
        <EmptyState icon={BadgeCheck} title={licensed.length === 0 ? "No licensed staff here" : "Every licence is valid for more than 90 days"} />
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/60 hover:bg-muted/60">
              <TableHead className="pl-5">Staff member</TableHead>
              <TableHead className="hidden md:table-cell">Licence</TableHead>
              <TableHead>Expiry</TableHead>
              <TableHead>Status</TableHead>
              {canRenew && (
                <TableHead className="pr-5">
                  <span className="sr-only">Renew</span>
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((r) => {
              const l = r.practitioner.licence;
              return (
                <TableRow key={r.practitioner.id}>
                  <TableCell className="pl-5 whitespace-normal">
                    <Link href={`/hr/staff/${r.practitioner.id}`} className="font-medium text-primary underline-offset-2 hover:underline">
                      {r.name}
                    </Link>
                    <span className="block text-xs text-muted-foreground">{r.practitioner.title}</span>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    {l ? (
                      <span className="flex flex-wrap items-center gap-1.5">
                        <CodeChip>{l.regulator}</CodeChip> <span className="font-mono text-sm">{l.number}</span>
                      </span>
                    ) : (
                      "–"
                    )}
                  </TableCell>
                  <TableCell className="whitespace-normal">
                    {l ? formatDate(l.expiryDate) : "–"}
                    <span className="block text-xs text-muted-foreground">{licenceWhen(r.licenceDaysLeft)}</span>
                  </TableCell>
                  <TableCell>
                    <StatusBadge tone={LICENCE_STATE[r.licenceState].tone}>{LICENCE_STATE[r.licenceState].label}</StatusBadge>
                  </TableCell>
                  {canRenew && (
                    <TableCell className="pr-5 text-right">
                      <Button size="sm" variant="outline" onClick={() => setRenewing(r)} aria-label={`Renew licence for ${r.name}`}>
                        Renew
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
      <LicenceDialog row={renewing} onClose={() => setRenewing(null)} />
    </Card>
  );
}
