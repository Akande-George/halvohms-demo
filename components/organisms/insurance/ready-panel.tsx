"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FileCheck2, FilePlus2 } from "lucide-react";
import { createClaimFromInvoice, type ReadyRow } from "@/lib/data";
import { formatNaira } from "@/lib/utils/money";
import { formatDate } from "@/lib/utils/time";
import { CodeChip } from "@/components/atoms/code-chip";
import { EmptyState } from "@/components/molecules/empty-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

/**
 * Bills with an HMO share and no claim yet. Bills whose visit is still open
 * are listed but greyed out: more charges may still come.
 */
export function ReadyPanel({ rows }: { rows: ReadyRow[] }) {
  const router = useRouter();
  const [error, setError] = useState<{ id: string; message: string }>();

  function create(invoiceId: string) {
    try {
      const claim = createClaimFromInvoice(invoiceId);
      router.push(`/insurance/claims/${claim.id}`);
    } catch (e) {
      setError({ id: invoiceId, message: (e as Error).message });
    }
  }

  return (
    <Card className="py-0 shadow-soft ring-border">
      {rows.length === 0 ? (
        <EmptyState icon={FileCheck2} title="Every HMO bill has a claim">
          New bills for insured patients appear here. They can be claimed once the visit or admission ends.
        </EmptyState>
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/60 hover:bg-muted/60">
              <TableHead className="pl-5">Patient</TableHead>
              <TableHead>Bill</TableHead>
              <TableHead className="hidden md:table-cell">HMO</TableHead>
              <TableHead className="text-right">HMO share</TableHead>
              <TableHead className="pr-5 text-right">
                <span className="sr-only">Create claim</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.invoice.id} className={r.blocker ? "text-muted-foreground" : undefined}>
                <TableCell className="pl-5">
                  <span className="font-medium">{r.patient.name}</span>
                  {r.patient.mrn && <span className="block font-mono text-xs">{r.patient.mrn}</span>}
                </TableCell>
                <TableCell>
                  <Link href={`/billing/${r.invoice.id}`} className="rounded-md hover:underline">
                    <CodeChip>{r.invoice.invoiceNumber}</CodeChip>
                  </Link>
                  <span className="mt-0.5 block text-xs">{formatDate(r.invoice.createdAt)}</span>
                </TableCell>
                <TableCell className="hidden md:table-cell">{r.payerName}</TableCell>
                <TableCell className="text-right font-semibold tabular-nums">{formatNaira(r.invoice.insuranceShareKobo)}</TableCell>
                <TableCell className="pr-5 text-right">
                  {r.blocker ? (
                    <span className="text-xs">{r.blocker.startsWith("Finish") ? "Visit still open" : r.blocker}</span>
                  ) : (
                    <>
                      <Button size="sm" onClick={() => create(r.invoice.id)}>
                        <FilePlus2 aria-hidden /> Create claim
                      </Button>
                      {error?.id === r.invoice.id && (
                        <span role="alert" className="mt-1 block text-xs whitespace-normal text-destructive-foreground">
                          {error.message}
                        </span>
                      )}
                    </>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Card>
  );
}
