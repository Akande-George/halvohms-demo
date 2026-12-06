"use client";

import { Printer } from "lucide-react";
import { getReceipt, PAYMENT_METHOD } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import { formatNaira } from "@/lib/utils/money";
import { formatDateTime } from "@/lib/utils/time";
import { ErrorState } from "@/components/molecules/error-state";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * A payment receipt. "Print" prints only the receipt: the page gets a
 * `print-receipt` class while printing, and globals.css hides everything else.
 */
export function ReceiptDialog({ paymentId, onClose }: { paymentId: string | null; onClose: () => void }) {
  return (
    <Dialog open={paymentId !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Receipt</DialogTitle>
          <DialogDescription>Give this to the patient. They can show it at the lab or pharmacy as proof of payment.</DialogDescription>
        </DialogHeader>
        {paymentId && <ReceiptBody paymentId={paymentId} />}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button
            onClick={() => {
              document.body.classList.add("print-receipt");
              window.print();
              document.body.classList.remove("print-receipt");
            }}
          >
            <Printer aria-hidden /> Print
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ReceiptBody({ paymentId }: { paymentId: string }) {
  const { data: r, error } = useData(() => getReceipt(paymentId), [paymentId]);
  if (error) return <ErrorState error={error} />;
  if (!r) return <Skeleton className="h-72 rounded-xl" />;
  const row = (label: string, value: string, strong = false) => (
    <div className="flex justify-between gap-4 py-1">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={strong ? "font-semibold tabular-nums" : "tabular-nums"}>{value}</dd>
    </div>
  );
  return (
    <div className="receipt-print rounded-xl border border-dashed bg-card p-5 font-mono text-sm">
      <div className="mb-3 border-b border-dashed pb-3 text-center">
        <p className="font-sans text-base font-semibold">{r.hospitalName}</p>
        <p className="font-sans text-xs text-muted-foreground">{r.facilityName}</p>
        {r.facilityAddress && <p className="font-sans text-xs text-muted-foreground">{r.facilityAddress}</p>}
      </div>
      <dl>
        {row("Receipt", r.payment.receiptNumber, true)}
        {row("Date", formatDateTime(r.payment.receivedAt))}
        {row("Patient", r.patientName)}
        {r.mrn && row("MRN", r.mrn)}
        {row("Bill", r.invoiceNumber)}
      </dl>
      <dl className="my-3 border-y border-dashed py-2">
        {row("Bill total", formatNaira(r.invoiceTotalKobo))}
        {r.insuranceShareKobo > 0 && row("HMO / NHIA pays", formatNaira(r.insuranceShareKobo))}
        {row("Method", PAYMENT_METHOD[r.payment.method])}
        {row("Paid", formatNaira(r.payment.amountKobo), true)}
        {r.payment.reference && row("Reference", r.payment.reference)}
        {row("Balance left", formatNaira(r.balanceAfterKobo), true)}
      </dl>
      <p className="text-center font-sans text-xs text-muted-foreground">Received by {r.cashier}. Demo receipt, not valid for payment.</p>
    </div>
  );
}
