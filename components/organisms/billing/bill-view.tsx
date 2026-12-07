"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, Ban, FileX2, HandCoins, Plus } from "lucide-react";
import { getBillView, PAYMENT_METHOD, type BillView as Bill } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import type { InvoiceLine } from "@/lib/types";
import { formatNaira } from "@/lib/utils/money";
import { formatDate, formatDateTime } from "@/lib/utils/time";
import { CodeChip } from "@/components/atoms/code-chip";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { PanelCard } from "@/components/molecules/panel-card";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { INVOICE_STATUS } from "../patients/chart/status-labels";
import { AddItemDialog } from "./add-item-dialog";
import { PaymentDialog } from "./payment-dialog";
import { CATEGORY_LABEL } from "./price-list-panel";
import { ReceiptDialog } from "./receipt-dialog";
import { VoidDialog } from "./void-dialog";

/** One bill: what was charged (grouped by department), who pays each line, payments and receipts. */
export function BillView({ invoiceId }: { invoiceId: string }) {
  const { data: bill, error } = useData(() => getBillView(invoiceId), [invoiceId]);
  const [dialog, setDialog] = useState<"pay" | "item" | "void" | null>(null);
  const [receiptId, setReceiptId] = useState<string | null>(null);

  const back = (
    <Link href="/billing" className="mb-4 inline-flex items-center gap-1.5 rounded-md text-sm font-medium text-muted-foreground hover:text-foreground">
      <ArrowLeft aria-hidden className="size-4" /> Billing
    </Link>
  );
  if (error) {
    return (
      <>
        {back}
        {error.name === "NotFoundError" ? (
          <Card className="shadow-soft ring-border">
            <EmptyState icon={FileX2} title="Bill not found" />
          </Card>
        ) : (
          <ErrorState error={error} />
        )}
      </>
    );
  }
  if (!bill) return <BillSkeleton />;
  const { invoice } = bill;
  const status = INVOICE_STATUS[invoice.invoiceStatus];

  return (
    <>
      {back}
      <Card className="shadow-soft mb-5 gap-3 p-5 ring-border">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="flex flex-wrap items-center gap-2">
              <CodeChip>{invoice.invoiceNumber}</CodeChip>
              <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
            </p>
            <Link href={`/patients/${bill.patient.id}`} className="mt-2 block text-xl font-semibold tracking-tight hover:text-primary">
              {bill.patient.name}
            </Link>
            <p className="text-sm text-muted-foreground">
              {bill.patient.mrn && <>MRN {bill.patient.mrn} · </>}
              {bill.facilityName} · opened {formatDate(invoice.createdAt)}
              {bill.visitReason && <> · {bill.visitReason}</>}
            </p>
            <p className="mt-1 text-sm">{bill.payerName ? <>Covered by <span className="font-medium">{bill.payerName}</span> (enrollee {bill.enrolleeId})</> : <span className="text-muted-foreground">Self-pay patient</span>}</p>
          </div>
          <div className="text-right">
            <p className="text-xs text-muted-foreground">Patient still owes</p>
            <p className="text-3xl font-bold tracking-tight tabular-nums">{formatNaira(bill.balanceKobo)}</p>
          </div>
        </div>
        {(bill.can.pay || bill.can.addItem || bill.can.void) && (
          <div className="flex flex-wrap gap-2 border-t pt-3">
            {bill.can.pay && (
              <Button onClick={() => setDialog("pay")}>
                <HandCoins aria-hidden /> Take payment
              </Button>
            )}
            {bill.can.addItem && (
              <Button variant="outline" onClick={() => setDialog("item")}>
                <Plus aria-hidden /> Add item
              </Button>
            )}
            {bill.can.void && (
              <Button variant="outline" className="ml-auto" onClick={() => setDialog("void")}>
                <Ban aria-hidden /> Void bill
              </Button>
            )}
          </div>
        )}
      </Card>

      <div className="grid gap-5 lg:grid-cols-3">
        <PanelCard title="Charges" description="Lines covered by the HMO show the patient's co-pay separately" className="lg:col-span-2">
          <LinesTable bill={bill} />
        </PanelCard>
        <PanelCard title="Payments" description={bill.payments.length ? `${bill.payments.length} so far` : "None yet"}>
          {bill.payments.length === 0 ? (
            <p className="px-5 pb-4 text-sm text-muted-foreground">No payments on this bill yet.</p>
          ) : (
            <ul className="divide-y border-t">
              {bill.payments.map((p) => (
                <li key={p.id} className="flex items-center gap-3 px-5 py-3">
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="font-semibold tabular-nums">{formatNaira(p.amountKobo)}</span> · {PAYMENT_METHOD[p.method]}
                    <span className="block text-xs text-muted-foreground">
                      {formatDateTime(p.receivedAt)} · {p.cashier}
                    </span>
                  </span>
                  <Button size="sm" variant="outline" onClick={() => setReceiptId(p.id)}>
                    Receipt
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </PanelCard>
      </div>

      <PaymentDialog bill={bill} open={dialog === "pay"} onClose={() => setDialog(null)} onPaid={setReceiptId} />
      <AddItemDialog invoiceId={invoice.id} facilityId={invoice.facilityId} open={dialog === "item"} onClose={() => setDialog(null)} />
      <VoidDialog invoiceId={invoice.id} invoiceNumber={invoice.invoiceNumber} open={dialog === "void"} onClose={() => setDialog(null)} />
      <ReceiptDialog paymentId={receiptId} onClose={() => setReceiptId(null)} />
    </>
  );
}

/** Lines grouped by category, with totals: whole bill, HMO share, patient share, paid, balance. */
function LinesTable({ bill }: { bill: Bill }) {
  const { invoice } = bill;
  const groups = new Map<string, InvoiceLine[]>();
  for (const line of invoice.lines) groups.set(line.category, [...(groups.get(line.category) ?? []), line]);
  if (invoice.lines.length === 0) return <EmptyState icon={FileX2} title="Nothing charged yet" />;
  const total = (label: string, value: number, strong = false) => (
    <TableRow className="hover:bg-transparent">
      <TableCell colSpan={3} className="pl-5 text-right text-muted-foreground">
        {label}
      </TableCell>
      <TableCell className={`pr-5 text-right tabular-nums ${strong ? "text-base font-bold" : "font-medium"}`}>{formatNaira(value)}</TableCell>
    </TableRow>
  );
  return (
    <Table>
      <TableHeader>
        <TableRow className="bg-muted/60 hover:bg-muted/60">
          <TableHead className="pl-5">Item</TableHead>
          <TableHead className="text-right">Qty</TableHead>
          <TableHead className="hidden text-right sm:table-cell">Unit price</TableHead>
          <TableHead className="pr-5 text-right">Amount</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {[...groups.entries()].map(([category, lines]) => (
          <GroupRows key={category} label={CATEGORY_LABEL[category as InvoiceLine["category"]]} lines={lines} />
        ))}
      </TableBody>
      <TableFooter className="bg-transparent">
        {total("Bill total", invoice.totalKobo)}
        {invoice.insuranceShareKobo > 0 && total(`${bill.payerName ?? "HMO"} pays (claimed)`, invoice.insuranceShareKobo)}
        {total("Patient pays", invoice.patientShareKobo)}
        {invoice.paidKobo > 0 && total("Paid so far", invoice.paidKobo)}
        {total("Balance", bill.balanceKobo, true)}
      </TableFooter>
    </Table>
  );
}

function GroupRows({ label, lines }: { label: string; lines: InvoiceLine[] }) {
  return (
    <>
      <TableRow className="bg-muted/30 hover:bg-muted/30">
        <TableCell colSpan={4} className="pl-5 text-xs font-semibold text-muted-foreground">
          {label}
        </TableCell>
      </TableRow>
      {lines.map((l) => (
        <TableRow key={l.id} className={l.totalKobo < 0 ? "text-muted-foreground" : undefined}>
          <TableCell className="pl-5 whitespace-normal">
            {l.description}
            {l.payer === "insurance" && (
              <StatusBadge tone="info" dot={false} className="ml-2">
                HMO
              </StatusBadge>
            )}
            {l.priceSource === "tariff" && <span className="block text-xs text-muted-foreground">HMO tariff price</span>}
            {l.payerNote && <span className="block text-xs text-warning-foreground">{l.payerNote}: patient pays</span>}
          </TableCell>
          <TableCell className="text-right tabular-nums">{l.quantity}</TableCell>
          <TableCell className="hidden text-right tabular-nums sm:table-cell">{formatNaira(l.unitPriceKobo)}</TableCell>
          <TableCell className="pr-5 text-right tabular-nums">{formatNaira(l.totalKobo)}</TableCell>
        </TableRow>
      ))}
    </>
  );
}

export function BillSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading bill">
      <Skeleton className="h-44 rounded-2xl" />
      <div className="grid gap-5 lg:grid-cols-3">
        <Skeleton className="h-96 rounded-2xl lg:col-span-2" />
        <Skeleton className="h-60 rounded-2xl" />
      </div>
    </div>
  );
}
