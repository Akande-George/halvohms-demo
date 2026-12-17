/**
 * Seed-time billing: the price list for each facility, and a helper that adds
 * a charge to the encounter's invoice (creating the invoice if needed).
 * Uses the same billing maths as the live data layer.
 */
import type { ChargeCategory, ID, InvoiceLine, ISODateTime, Kobo, PaymentMethod } from "@/lib/types";
import { DRUGS } from "@/lib/codes/atc";
import { LAB_TESTS } from "@/lib/codes/loinc";
import { IMAGING_TESTS, PROCEDURES, SERVICE_FEES } from "@/lib/codes/procedures";
import { BILLABLE_SUPPLIES, findInventoryItem } from "@/lib/codes/inventory-items";
import { computeInvoiceTotals, priceLine } from "@/lib/data/billing-math";
import { pad } from "@/lib/utils/ids";
import { nextId, nextNumber, stamp, type SeedContext } from "./context";
import { FAC } from "./organisation";

/** Lagos costs more to run; the Offa clinic charges less. */
const PRICE_FACTOR: Record<ID, number> = { [FAC.ILR]: 1, [FAC.LAG]: 1.25, [FAC.OFA]: 0.85 };

/** Round to the nearest ₦50, as hospital price lists usually are. */
function roundPrice(kobo: number): Kobo {
  return Math.round(kobo / 5000) * 5000;
}

export function seedPriceList(ctx: SeedContext): void {
  const at = new Date(Date.UTC(ctx.now.getUTCFullYear(), 0, 2)).toISOString();
  for (const facility of ctx.db.facilities) {
    const factor = PRICE_FACTOR[facility.id] ?? 1;
    const isClinic = facility.type === "clinic";
    const add = (code: string, name: string, category: ChargeCategory, baseKobo: Kobo) => {
      ctx.db.priceList.push({
        id: nextId(ctx, "price"),
        ...stamp(facility.id, at),
        code,
        name,
        category,
        // Free items (such as HIV drugs from the national programme) stay free
        priceKobo: baseKobo === 0 ? 0 : Math.max(5000, roundPrice(baseKobo * factor)),
      });
    };
    SERVICE_FEES.forEach((fee) => add(fee.code, fee.name, fee.category, fee.naira * 100));
    LAB_TESTS.forEach((test) => add(test.loinc, test.shortName, "laboratory", test.priceKobo));
    DRUGS.forEach((drug) => {
      // Drug prices are per unit and can be small, so they are not rounded to ₦50
      ctx.db.priceList.push({
        id: nextId(ctx, "price"),
        ...stamp(facility.id, at),
        code: drug.id,
        name: `${drug.genericName} ${drug.strength} (${drug.unit})`,
        category: "drug",
        priceKobo: Math.round(drug.priceKobo * factor),
      });
    });
    // The clinic has no radiology or theatre
    if (!isClinic) {
      IMAGING_TESTS.forEach((test) => add(test.code, test.name, "imaging", test.priceKobo));
      PROCEDURES.forEach((proc) => add(proc.code, proc.name, "procedure", proc.priceKobo));
    } else {
      PROCEDURES.filter((p) => p.category === "minor" || p.id === "proc-svd").forEach((proc) =>
        add(proc.code, proc.name, "procedure", proc.priceKobo),
      );
    }
    BILLABLE_SUPPLIES.forEach((s) => add(s.code, findInventoryItem(s.itemId)!.name, "consumable", s.naira * 100));
    ctx.db.wards
      .filter((w) => w.facilityId === facility.id)
      .forEach((ward) => add(`BED-${ward.id}`, `${ward.name}, per day`, "bed", ward.dailyRateKobo));
  }
}

export function priceOf(ctx: SeedContext, facilityId: ID, code: string): Kobo {
  const item = ctx.db.priceList.find((p) => p.facilityId === facilityId && p.code === code);
  if (!item) throw new Error(`No price for ${code} at ${facilityId}`);
  return item.priceKobo;
}

export interface SeedChargeInput {
  patientId: ID;
  encounterId: ID;
  facilityId: ID;
  category: ChargeCategory;
  code: string;
  description: string;
  quantity?: number;
  /** Defaults to the facility price list */
  unitPriceKobo?: Kobo;
  sourceType?: InvoiceLine["sourceType"];
  sourceId?: ID;
  at: ISODateTime;
  by: ID;
}

/** Add a charge to the encounter's invoice. Returns the invoice id. */
export function seedCharge(ctx: SeedContext, input: SeedChargeInput): ID {
  const facility = ctx.db.facilities.find((f) => f.id === input.facilityId)!;
  let index = ctx.db.invoices.findIndex((i) => i.encounterId === input.encounterId && i.invoiceStatus !== "void");
  if (index === -1) {
    const coverage = ctx.db.coverages.find((c) => c.patientId === input.patientId && c.coverageStatus === "active");
    ctx.db.invoices.push({
      id: nextId(ctx, "inv"),
      resourceType: "Invoice",
      ...stamp(input.facilityId, input.at, input.by),
      invoiceNumber: `${facility.code}-INV-${pad(nextNumber(ctx, `inv-${facility.id}`) + 5000, 6)}`,
      patientId: input.patientId,
      encounterId: input.encounterId,
      coverageId: coverage?.id,
      lines: [],
      totalKobo: 0,
      patientShareKobo: 0,
      insuranceShareKobo: 0,
      paidKobo: 0,
      invoiceStatus: "issued",
      issuedAt: input.at,
    });
    index = ctx.db.invoices.length - 1;
  }

  const invoice = ctx.db.invoices[index];
  const coverage = ctx.db.coverages.find((c) => c.id === invoice.coverageId);
  const plan = ctx.db.insurancePlans.find((p) => p.id === coverage?.planId);
  const quantity = input.quantity ?? 1;
  const listPriceKobo = input.unitPriceKobo ?? priceOf(ctx, input.facilityId, input.code);
  // Same rules as live billing: the HMO's tariff and drug list
  const tariff = coverage ? ctx.db.tariffs.find((t) => t.payerId === coverage.payerId && t.effectiveFrom <= input.at.slice(0, 10)) : undefined;
  const payerCode = coverage ? ctx.db.payers.find((p) => p.id === coverage.payerId)?.code : undefined;
  const priced = priceLine({ category: input.category, code: input.code, listPriceKobo, fixedPrice: input.unitPriceKobo !== undefined }, coverage, plan, tariff, payerCode);
  const line: InvoiceLine = {
    id: nextId(ctx, "line"),
    category: input.category,
    code: input.code,
    description: input.description,
    quantity,
    ...priced,
    totalKobo: priced.unitPriceKobo * quantity,
    sourceType: input.sourceType,
    sourceId: input.sourceId,
    addedAt: input.at,
  };
  ctx.db.invoices[index] = computeInvoiceTotals({ ...invoice, lines: [...invoice.lines, line], updatedAt: input.at }, plan);
  return invoice.id;
}

/** Record a payment and update the invoice. */
export function seedPayment(
  ctx: SeedContext,
  invoiceId: ID,
  amountKobo: Kobo,
  method: PaymentMethod,
  at: ISODateTime,
  by: ID,
): void {
  // Money can't arrive in the future: late in the day an encounter's "+90 min" could pass the clock
  const latest = new Date(ctx.now.getTime() - 60_000).toISOString();
  if (at > latest) at = latest;
  const index = ctx.db.invoices.findIndex((i) => i.id === invoiceId);
  const invoice = ctx.db.invoices[index];
  const facility = ctx.db.facilities.find((f) => f.id === invoice.facilityId)!;
  ctx.db.payments.push({
    id: nextId(ctx, "pay"),
    ...stamp(invoice.facilityId, at, by),
    invoiceId,
    patientId: invoice.patientId,
    amountKobo,
    method,
    receiptNumber: `${facility.code}-RCT-${pad(nextNumber(ctx, `rct-${facility.id}`) + 8000, 6)}`,
    reference: method === "bank-transfer" ? `TRF${ctx.rng.int(10_000_000, 99_999_999)}` : method === "pos" ? `POS${ctx.rng.int(100_000, 999_999)}` : undefined,
    receivedBy: by,
    receivedAt: at,
  });
  const coverage = ctx.db.coverages.find((c) => c.id === invoice.coverageId);
  const plan = ctx.db.insurancePlans.find((p) => p.id === coverage?.planId);
  ctx.db.invoices[index] = computeInvoiceTotals({ ...invoice, paidKobo: invoice.paidKobo + amountKobo, updatedAt: at }, plan);
}
