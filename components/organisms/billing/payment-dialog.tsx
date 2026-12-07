"use client";

import { SummaryList, useConfirm } from "@/components/molecules/confirm-provider";
import { useState, type FormEvent } from "react";
import { paymentSchema, recordPayment, type BillView } from "@/lib/data";
import { formatNaira, koboToNaira, nairaToKobo } from "@/lib/utils/money";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

const METHODS = [
  { value: "cash", label: "Cash" },
  { value: "pos", label: "POS (card)" },
  { value: "bank-transfer", label: "Bank transfer" },
];

/** Take a full or part payment. The amount starts at the full balance; type less for a part payment. */
export function PaymentDialog({ bill, open, onClose, onPaid }: { bill: BillView; open: boolean; onClose: () => void; onPaid: (paymentId: string) => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl sm:max-w-md">{open && <PaymentForm bill={bill} onClose={onClose} onPaid={onPaid} />}</DialogContent>
    </Dialog>
  );
}

function PaymentForm({ bill, onClose, onPaid }: { bill: BillView; onClose: () => void; onPaid: (paymentId: string) => void }) {
  const [amount, setAmount] = useState(String(koboToNaira(bill.balanceKobo)));
  const [method, setMethod] = useState("cash");
  const [reference, setReference] = useState("");
  const [errors, setErrors] = useState<{ amount?: string; method?: string; reference?: string; form?: string }>({});
  const confirm = useConfirm();
  const naira = Number(amount.replace(/,/g, ""));
  const part = Number.isFinite(naira) && nairaToKobo(naira) < bill.balanceKobo;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = paymentSchema.safeParse({ amountKobo: Number.isFinite(naira) ? nairaToKobo(naira) : NaN, method, reference: reference || undefined });
    if (!parsed.success) {
      const f = parsed.error.flatten().fieldErrors;
      setErrors({ amount: f.amountKobo?.[0] && "Enter an amount more than ₦0", method: f.method?.[0], reference: f.reference?.[0] });
      return;
    }
    const ok = await confirm({
      title: `Take ${formatNaira(parsed.data.amountKobo)}?`,
      description: "A receipt is issued. Payments cannot be deleted; a mistake needs a refund through the facility admin.",
      confirmLabel: "Take payment",
      kind: "permanent",
      details: <SummaryList rows={[["Bill", bill.invoice.invoiceNumber], ["Amount", formatNaira(parsed.data.amountKobo)], ["Method", parsed.data.method], ["Reference", parsed.data.reference]]} />,
    });
    if (!ok) return;
    try {
      const payment = recordPayment(bill.invoice.id, parsed.data);
      onClose();
      onPaid(payment.id);
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>Take payment</DialogTitle>
        <DialogDescription>
          {bill.patient.name} owes {formatNaira(bill.balanceKobo)} on {bill.invoice.invoiceNumber}.
        </DialogDescription>
      </DialogHeader>
      <FormField id="pay-amount" label="Amount (₦)" error={errors.amount ?? errors.form} hint={part && !errors.amount ? "Part payment: the rest stays on the bill." : undefined}>
        <Input id="pay-amount" inputMode="decimal" className="h-10 text-lg font-semibold tabular-nums" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ""))} aria-invalid={!!errors.amount || undefined} />
      </FormField>
      <FormField id="pay-method" label="How the patient paid" error={errors.method}>
        <ChoiceSelect id="pay-method" value={method} onChange={setMethod} options={METHODS} />
      </FormField>
      {method !== "cash" && (
        <FormField id="pay-ref" label={method === "pos" ? "POS reference (from the slip)" : "Transfer reference"} error={errors.reference}>
          <Input id="pay-ref" className="h-10" value={reference} onChange={(e) => setReference(e.target.value)} aria-invalid={!!errors.reference || undefined} />
        </FormField>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">{part ? "Take part payment" : "Take payment"}</Button>
      </DialogFooter>
    </form>
  );
}
