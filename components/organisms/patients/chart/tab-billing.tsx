import Link from "next/link";
import { Receipt, ShieldCheck } from "lucide-react";
import { balanceDue, type PatientChart } from "@/lib/data";
import { formatDate } from "@/lib/utils/time";
import { formatNaira } from "@/lib/utils/money";
import { CodeChip } from "@/components/atoms/code-chip";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { PanelCard } from "@/components/molecules/panel-card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CLAIM_STATUS, INVOICE_STATUS } from "./status-labels";

/** Invoices (what the patient owes) and insurance claims. Amounts are stored in kobo and shown in naira. */
export function BillingTab({ chart, canOpenClaims }: { chart: PatientChart; canOpenClaims: boolean }) {
  const owed = chart.invoices.reduce((sum, i) => sum + (i.invoiceStatus === "void" ? 0 : balanceDue(i)), 0);
  return (
    <div className="space-y-4">
      {!chart.limitedView && (
        <PanelCard title="Invoices" description={owed > 0 ? `${formatNaira(owed)} outstanding` : "Nothing outstanding"}>
          {chart.invoices.length === 0 ? (
            <EmptyState icon={Receipt} title="No invoices yet" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/60 hover:bg-muted/60">
                  <TableHead className="pl-5">Invoice</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="hidden text-right md:table-cell">Insurance pays</TableHead>
                  <TableHead className="text-right">Balance</TableHead>
                  <TableHead className="pr-5">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {chart.invoices.map((inv) => (
                  <TableRow key={inv.id}>
                    <TableCell className="pl-5">
                      <Link href={`/billing/${inv.id}`} className="rounded hover:underline" aria-label={`Open bill ${inv.invoiceNumber}`}>
                        <CodeChip>{inv.invoiceNumber}</CodeChip>
                      </Link>
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        {formatDate(inv.createdAt)} · {inv.lines.length} {inv.lines.length === 1 ? "item" : "items"}
                      </span>
                    </TableCell>
                    <TableCell className="text-right text-sm tabular-nums">{formatNaira(inv.totalKobo)}</TableCell>
                    <TableCell className="hidden text-right text-sm text-muted-foreground tabular-nums md:table-cell">{inv.insuranceShareKobo > 0 ? formatNaira(inv.insuranceShareKobo) : "–"}</TableCell>
                    <TableCell className="text-right text-sm font-semibold tabular-nums">{inv.invoiceStatus === "void" ? "–" : formatNaira(balanceDue(inv))}</TableCell>
                    <TableCell className="pr-5">
                      <StatusBadge tone={INVOICE_STATUS[inv.invoiceStatus].tone}>{INVOICE_STATUS[inv.invoiceStatus].label}</StatusBadge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </PanelCard>
      )}

      <PanelCard title="Insurance claims" description="Sent to the patient's HMO or NHIA">
        {chart.claims.length === 0 ? (
          <EmptyState icon={ShieldCheck} title="No claims" />
        ) : (
          <ul className="divide-y border-t">
            {chart.claims.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                {canOpenClaims ? (
                  <Link href={`/insurance/claims/${c.id}`} className="rounded-md hover:underline">
                    <CodeChip>{c.claimNumber}</CodeChip>
                  </Link>
                ) : (
                  <CodeChip>{c.claimNumber}</CodeChip>
                )}
                <span className="min-w-0 flex-1 text-sm text-foreground">
                  {chart.names[c.payerId]}
                  <span className="block text-xs text-muted-foreground">
                    {c.diagnosis.map((d) => d.display).join(", ")} · {formatDate(c.submittedAt ?? c.createdAt)}
                  </span>
                </span>
                <span className="text-sm font-semibold tabular-nums">{formatNaira(c.totalKobo)}</span>
                <StatusBadge tone={CLAIM_STATUS[c.claimStatus].tone}>{CLAIM_STATUS[c.claimStatus].label}</StatusBadge>
              </li>
            ))}
          </ul>
        )}
      </PanelCard>
    </div>
  );
}
