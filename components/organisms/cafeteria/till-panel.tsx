"use client";

import { useState } from "react";
import { CheckCircle2, Minus, Plus, ShoppingBasket, X } from "lucide-react";
import { CATEGORY_ORDER, recordSale, saleSchema, type CafeteriaDesk } from "@/lib/data";
import type { CafeteriaCustomer, CafeteriaPayment } from "@/lib/types";
import { formatNaira } from "@/lib/utils/money";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { SummaryList, useConfirm } from "@/components/molecules/confirm-provider";
import { EmptyState } from "@/components/molecules/empty-state";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { CATEGORY_LABEL, PAYMENT_LABEL } from "./cafeteria-labels";

const CUSTOMERS: [CafeteriaCustomer, string][] = [
  ["visitor", "Visitor"],
  ["staff", "Staff member"],
  ["patient", "Patient on a ward"],
];

/** The till: tap dishes to build an order, choose who is buying and how they pay. */
export function TillPanel({ desk }: { desk: CafeteriaDesk }) {
  const confirm = useConfirm();
  const [cart, setCart] = useState<Record<string, number>>({});
  const [customer, setCustomer] = useState<CafeteriaCustomer>("visitor");
  const [staffId, setStaffId] = useState("");
  const [encounterId, setEncounterId] = useState("");
  const [payment, setPayment] = useState<CafeteriaPayment | "">("cash");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState("");

  const available = desk.menu.filter((m) => m.available);
  const lines = Object.entries(cart)
    .map(([id, quantity]) => ({ item: desk.menu.find((m) => m.id === id)!, quantity }))
    .filter((l) => l.item && l.quantity > 0);
  const total = lines.reduce((t, l) => t + l.item.priceKobo * l.quantity, 0);
  const add = (id: string, by: number) => {
    setDone("");
    setCart((c) => ({ ...c, [id]: Math.max(0, Math.min(50, (c[id] ?? 0) + by)) }));
  };
  // A patient's meal can go on their bill; everyone else pays now
  const payments: CafeteriaPayment[] = customer === "patient" ? ["patient-bill", "cash", "pos", "bank-transfer"] : ["cash", "pos", "bank-transfer"];

  async function submit() {
    const input = { customer, staffId: staffId || undefined, encounterId: encounterId || undefined, paymentMethod: payment, lines: lines.map((l) => ({ menuItemId: l.item.id, quantity: l.quantity })) };
    const parsed = saleSchema.safeParse(input);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      return setErrors(next);
    }
    setErrors({});
    const who =
      customer === "staff" ? desk.buyers.staff.find((s) => s.id === staffId)?.name : customer === "patient" ? desk.buyers.patients.find((p) => p.encounterId === encounterId)?.name : "Visitor";
    const ok = await confirm({
      title: payment === "patient-bill" ? "Add this meal to the hospital bill?" : `Take ${formatNaira(total)}?`,
      description: payment === "patient-bill" ? "It appears on the patient's invoice for the cashier to collect." : "A sale can only be voided by the catering manager.",
      confirmLabel: payment === "patient-bill" ? "Add to bill" : "Record sale",
      kind: "plain",
      details: (
        <SummaryList
          rows={[
            ["For", who ?? ""],
            ["Items", lines.map((l) => `${l.quantity} × ${l.item.name}`).join(", ")],
            ["Total", formatNaira(total)],
            ["Payment", PAYMENT_LABEL[payment as CafeteriaPayment]],
          ]}
        />
      ),
    });
    if (!ok) return;
    try {
      const sale = recordSale(desk.facility.id, parsed.data);
      setDone(`Sale ${sale.saleNumber} recorded: ${formatNaira(sale.totalKobo)}${payment === "patient-bill" ? ", added to the hospital bill" : ""}.`);
      setCart({});
      setStaffId("");
      setEncounterId("");
      setPayment(customer === "patient" ? "patient-bill" : "cash");
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_22rem]">
      <div className="space-y-4">
        {available.length === 0 && (
          <Card className="shadow-soft ring-border">
            <EmptyState icon={ShoppingBasket} title="Nothing available to sell">
              Mark dishes available on the Menu tab.
            </EmptyState>
          </Card>
        )}
        {CATEGORY_ORDER.map((category) => {
          const dishes = available.filter((m) => m.category === category);
          if (!dishes.length) return null;
          return (
            <section key={category} aria-labelledby={`till-${category}`}>
              <h2 id={`till-${category}`} className="mb-2 text-sm font-semibold tracking-wide text-muted-foreground uppercase">
                {CATEGORY_LABEL[category]}
              </h2>
              <ul className="grid grid-cols-2 gap-2 md:grid-cols-3">
                {dishes.map((d) => (
                  <li key={d.id}>
                    <button
                      type="button"
                      onClick={() => add(d.id, 1)}
                      className="flex h-full min-h-16 w-full flex-col items-start justify-between gap-1 rounded-xl border bg-card px-3 py-2 text-left shadow-soft transition-colors hover:border-primary/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                    >
                      <span className="text-sm leading-snug font-medium">{d.name}</span>
                      <span className="flex w-full items-center justify-between text-sm">
                        <span className="tabular-nums">{formatNaira(d.priceKobo)}</span>
                        {cart[d.id] ? <span className="rounded-md bg-primary px-1.5 text-xs font-semibold text-primary-foreground tabular-nums">× {cart[d.id]}</span> : null}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      <Card id="till-order" className="shadow-soft h-fit scroll-mt-4 gap-4 p-5 ring-border lg:sticky lg:top-4">
        <h2 className="font-semibold">Order</h2>
        {lines.length === 0 ? (
          <p className="text-sm text-muted-foreground">Tap a dish to add it.</p>
        ) : (
          <ul className="space-y-2">
            {lines.map(({ item, quantity }) => (
              <li key={item.id} className="flex items-center gap-2 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{item.name}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">{formatNaira(item.priceKobo * quantity)}</span>
                </span>
                <Button type="button" variant="outline" size="icon" className="size-8" aria-label={`One less ${item.name}`} onClick={() => add(item.id, -1)}>
                  <Minus aria-hidden />
                </Button>
                <span className="w-6 text-center tabular-nums">{quantity}</span>
                <Button type="button" variant="outline" size="icon" className="size-8" aria-label={`One more ${item.name}`} onClick={() => add(item.id, 1)}>
                  <Plus aria-hidden />
                </Button>
                <Button type="button" variant="ghost" size="icon" className="size-8" aria-label={`Remove ${item.name}`} onClick={() => add(item.id, -quantity)}>
                  <X aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        )}
        {errors.lines && <p className="text-sm text-destructive-foreground">{errors.lines}</p>}
        <div className="flex items-baseline justify-between border-t pt-3">
          <span className="text-sm text-muted-foreground">Total</span>
          <span className="text-2xl font-bold tabular-nums">{formatNaira(total)}</span>
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Who is buying</legend>
          <RadioGroup
            value={customer}
            onValueChange={(v) => {
              const next = v as CafeteriaCustomer;
              setCustomer(next);
              setPayment(next === "patient" ? "patient-bill" : "cash");
              setErrors({});
            }}
          >
            {CUSTOMERS.map(([value, label]) => (
              <div key={value} className="flex items-center gap-2">
                <RadioGroupItem id={`cust-${value}`} value={value} />
                <Label htmlFor={`cust-${value}`} className="font-normal">
                  {label}
                </Label>
              </div>
            ))}
          </RadioGroup>
        </fieldset>
        {customer === "staff" && (
          <FormField id="till-staff" label="Staff member" error={errors.staffId}>
            <ChoiceSelect id="till-staff" value={staffId} onChange={setStaffId} options={desk.buyers.staff.map((s) => ({ value: s.id, label: s.name }))} invalid={!!errors.staffId} />
          </FormField>
        )}
        {customer === "patient" && (
          <FormField id="till-patient" label="Patient (bed)" error={errors.encounterId}>
            <ChoiceSelect id="till-patient" value={encounterId} onChange={setEncounterId} options={desk.buyers.patients.map((p) => ({ value: p.encounterId, label: `${p.bed} · ${p.name}` }))} invalid={!!errors.encounterId} />
          </FormField>
        )}
        <FormField id="till-pay" label="Payment" error={errors.paymentMethod}>
          <ChoiceSelect id="till-pay" value={payment} onChange={(v) => setPayment(v as CafeteriaPayment)} options={payments.map((p) => ({ value: p, label: PAYMENT_LABEL[p] }))} invalid={!!errors.paymentMethod} />
        </FormField>
        {errors.form && (
          <p role="alert" className="rounded-lg bg-destructive-tint px-3 py-2 text-sm text-destructive-foreground">
            {errors.form}
          </p>
        )}
        {done && (
          <p role="status" className="flex items-start gap-2 rounded-lg bg-success-tint px-3 py-2 text-sm text-success-foreground">
            <CheckCircle2 aria-hidden className="mt-0.5 size-4 shrink-0" /> {done}
          </p>
        )}
        <Button onClick={submit} disabled={lines.length === 0} size="lg">
          {payment === "patient-bill" ? "Add to hospital bill" : "Record sale"}
        </Button>
      </Card>

      {/* On phones and tablets the order sits below the menu, so keep the total in view (above the Ask Halvo button) */}
      {lines.length > 0 && (
        <div className="sticky bottom-20 z-10 flex items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3 shadow-lg lg:hidden">
          <span className="text-sm">
            {lines.reduce((t, l) => t + l.quantity, 0)} item{lines.reduce((t, l) => t + l.quantity, 0) === 1 ? "" : "s"} · <span className="font-semibold tabular-nums">{formatNaira(total)}</span>
          </span>
          <Button size="sm" onClick={() => document.getElementById("till-order")?.scrollIntoView({ behavior: "smooth" })}>
            Go to order
          </Button>
        </div>
      )}
    </div>
  );
}
