import { Scale } from "lucide-react";
import type { PayerReconciliation } from "@/lib/data";
import { formatNaira, sumKobo } from "@/lib/utils/money";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";

/**
 * Per payer: what was claimed, what the HMO approved, what it has paid, and
 * what it still owes. "Disallowed" is money the HMO cut or rejected.
 */
export function ReconciliationPanel({ rows, isPayer }: { rows: PayerReconciliation[]; isPayer: boolean }) {
  if (rows.length === 0) {
    return (
      <Card className="py-0 shadow-soft ring-border">
        <EmptyState icon={Scale} title="No claims to reconcile yet" />
      </Card>
    );
  }
  const total = (pick: (r: PayerReconciliation) => number) => formatNaira(sumKobo(rows.map(pick)));

  return (
    <div className="space-y-3">
      <p className="max-w-3xl text-sm text-muted-foreground">
        {isPayer
          ? "What the hospital has claimed from you, what you approved and what you have paid."
          : "Match this against the HMO remittance and bank statements. Approved claims past the HMO's payment terms are flagged as overdue."}
      </p>
      <Card className="py-0 shadow-soft ring-border">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/60 hover:bg-muted/60">
              <TableHead className="pl-5">Payer</TableHead>
              <TableHead className="text-right">Claims</TableHead>
              <TableHead className="text-right">Claimed</TableHead>
              <TableHead className="hidden text-right md:table-cell">Approved</TableHead>
              <TableHead className="text-right">Paid</TableHead>
              <TableHead className="text-right">Still owed</TableHead>
              <TableHead className="hidden pr-5 text-right lg:table-cell">Disallowed</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.payer.id}>
                <TableCell className="pl-5">
                  <span className="font-medium">{r.payer.name}</span>
                  <span className="block text-xs text-muted-foreground">Pays within {r.payer.paymentTermsDays} days</span>
                  {r.overdueCount > 0 && (
                    <StatusBadge tone="danger" className="mt-1">
                      {r.overdueCount} overdue
                    </StatusBadge>
                  )}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {r.claimCount}
                  <span className="block text-xs text-muted-foreground">
                    {r.byStatus.submitted} waiting · {r.byStatus.queried} queried
                  </span>
                </TableCell>
                <TableCell className="text-right tabular-nums">{formatNaira(r.claimedKobo)}</TableCell>
                <TableCell className="hidden text-right tabular-nums md:table-cell">{formatNaira(r.approvedKobo)}</TableCell>
                <TableCell className="text-right text-success-foreground tabular-nums">{formatNaira(r.paidKobo)}</TableCell>
                <TableCell className="text-right font-semibold tabular-nums">{formatNaira(r.awaitingPaymentKobo)}</TableCell>
                <TableCell className="hidden pr-5 text-right text-muted-foreground tabular-nums lg:table-cell">{formatNaira(r.disallowedKobo)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow className="font-semibold">
              <TableCell className="pl-5">All payers</TableCell>
              <TableCell className="text-right tabular-nums">{rows.reduce((t, r) => t + r.claimCount, 0)}</TableCell>
              <TableCell className="text-right tabular-nums">{total((r) => r.claimedKobo)}</TableCell>
              <TableCell className="hidden text-right tabular-nums md:table-cell">{total((r) => r.approvedKobo)}</TableCell>
              <TableCell className="text-right tabular-nums">{total((r) => r.paidKobo)}</TableCell>
              <TableCell className="text-right tabular-nums">{total((r) => r.awaitingPaymentKobo)}</TableCell>
              <TableCell className="hidden pr-5 text-right tabular-nums lg:table-cell">{total((r) => r.disallowedKobo)}</TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      </Card>
    </div>
  );
}
