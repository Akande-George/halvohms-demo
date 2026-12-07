/**
 * Pure billing arithmetic, with no storage. Shared by the live data layer and
 * the seed builder so both split invoices between patient and HMO the same way.
 */
import type { BenefitLimit, ChargeCategory, Coverage, InsurancePlan, Invoice, InvoiceLine, Kobo, PayerTariff } from "@/lib/types";
import { percentOf, sumKobo } from "@/lib/utils/money";

export function benefitFor(plan: InsurancePlan | undefined, category: ChargeCategory): BenefitLimit | undefined {
  return plan?.benefits.find((b) => b.category === category);
}

/** Who pays a new line: the HMO if the patient has active cover that includes this category. */
export function linePayer(
  category: ChargeCategory,
  coverage: Coverage | undefined,
  plan: InsurancePlan | undefined,
): InvoiceLine["payer"] {
  if (!coverage || coverage.coverageStatus !== "active") return "self";
  return benefitFor(plan, category) ? "insurance" : "self";
}

/** Split one line into the patient's part (co-pay) and the HMO's part. */
export function lineShares(line: InvoiceLine, plan: InsurancePlan | undefined): { patient: Kobo; insurance: Kobo } {
  if (line.payer === "self") return { patient: line.totalKobo, insurance: 0 };
  const copay = benefitFor(plan, line.category)?.copayPercent ?? 100;
  const patient = percentOf(line.totalKobo, copay);
  return { patient, insurance: line.totalKobo - patient };
}

/** Recalculate totals, shares and status after lines or payments change. */
export function computeInvoiceTotals(invoice: Invoice, plan: InsurancePlan | undefined): Invoice {
  const shares = invoice.lines.map((line) => lineShares(line, plan));
  const totalKobo = sumKobo(invoice.lines.map((l) => l.totalKobo));
  const patientShareKobo = sumKobo(shares.map((s) => s.patient));
  const insuranceShareKobo = sumKobo(shares.map((s) => s.insurance));

  let invoiceStatus = invoice.invoiceStatus;
  if (invoiceStatus !== "void" && invoiceStatus !== "draft") {
    if (invoice.paidKobo >= patientShareKobo) invoiceStatus = "paid";
    else if (invoice.paidKobo > 0) invoiceStatus = "part-paid";
    else invoiceStatus = "issued";
  }
  return { ...invoice, totalKobo, patientShareKobo, insuranceShareKobo, invoiceStatus };
}

/** What the patient still owes on an invoice. */
export function balanceDue(invoice: Invoice): Kobo {
  if (invoice.invoiceStatus === "void") return 0;
  return Math.max(0, invoice.patientShareKobo - invoice.paidKobo);
}

// ─── HMO tariffs and formularies ────────────────────────────────────────

/** The HMO's agreed price for an item: a fixed price if set, else a percentage of the list price. */
export function tariffPrice(tariff: PayerTariff, category: ChargeCategory, code: string, listPriceKobo: Kobo): Kobo {
  const fixed = tariff.overrides.find((o) => o.code === code);
  if (fixed) return fixed.priceKobo;
  const percent = tariff.categoryPercent[category];
  if (percent === undefined || listPriceKobo === 0) return listPriceKobo;
  // Drug prices are per unit and small, so round to the kobo; others to the nearest naira
  return category === "drug" ? Math.round((listPriceKobo * percent) / 100) : Math.round((listPriceKobo * percent) / 10000) * 100;
}

/** Is this drug on the scheme's formulary (its list of drugs it pays for)? */
export function onFormulary(tariff: PayerTariff | undefined, drugId: string): boolean {
  if (!tariff || tariff.formulary === "all") return true;
  return tariff.formulary.includes(drugId);
}

/**
 * Price and payer for a new line, with the tariff and formulary applied:
 * covered lines take the HMO's agreed price; drugs off the scheme's list
 * are the patient's to pay, at the list price.
 */
export function priceLine(
  input: { category: ChargeCategory; code: string; listPriceKobo: Kobo; fixedPrice: boolean },
  coverage: Coverage | undefined,
  plan: InsurancePlan | undefined,
  tariff: PayerTariff | undefined,
  payerName = "the HMO",
): Pick<InvoiceLine, "payer" | "unitPriceKobo" | "priceSource" | "payerNote"> {
  let payer = linePayer(input.category, coverage, plan);
  let payerNote: string | undefined;
  if (payer === "insurance" && input.category === "drug" && !onFormulary(tariff, input.code)) {
    payer = "self";
    payerNote = `Not on the ${payerName} drug list`;
  }
  const useTariff = payer === "insurance" && !!tariff && !input.fixedPrice;
  const unitPriceKobo = useTariff ? tariffPrice(tariff!, input.category, input.code, input.listPriceKobo) : input.listPriceKobo;
  return { payer, unitPriceKobo, priceSource: useTariff && unitPriceKobo !== input.listPriceKobo ? "tariff" : "list", ...(payerNote ? { payerNote } : {}) };
}
