/**
 * Billing: price lists, invoices, payments and outstanding balances.
 *
 * Other modules call postCharge() so their actions land on the patient's
 * invoice automatically: a lab order, a dispensed drug, a bed-day, an operation.
 */
import type {
  ChargeCategory,
  FacilityScope,
  ID,
  Invoice,
  InvoiceLine,
  InvoiceStatus,
  Kobo,
  Patient,
  Payment,
  PayerTariff,
  PriceListItem,
} from "@/lib/types";
import { newId, pad } from "@/lib/utils/ids";
import { formatNaira, sumKobo } from "@/lib/utils/money";
import { nowIso } from "@/lib/utils/time";
import { assertCan, assertFacilityAccess, inFacilities, resolveScope } from "./access";
import { logAudit } from "./audit";
import { balanceDue, computeInvoiceTotals, priceLine } from "./billing-math";
import { NotFoundError, RuleError } from "./errors";
import { activeOnly, findRecord, insertRecord, listRecords, updateRecord } from "./records";
import { invoiceItemSchema, paymentSchema, voidReasonSchema, type PaymentInput } from "./schemas";

export { balanceDue };

// ─── Price list ─────────────────────────────────────────────────────────

export function getPriceList(facilityId: ID, filter: { category?: ChargeCategory; search?: string } = {}): PriceListItem[] {
  const user = assertCan("price-list", "view");
  assertFacilityAccess(user, facilityId, "That price list");
  const q = filter.search?.trim().toLowerCase();
  return activeOnly(listRecords("priceList"))
    .filter((p) => p.facilityId === facilityId)
    .filter((p) => !filter.category || p.category === filter.category)
    .filter((p) => !q || p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q))
    .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
}

/** Price of a catalogue code at a facility (no permission check: used by other modules). */
export function priceFor(facilityId: ID, code: string): PriceListItem | undefined {
  return activeOnly(listRecords("priceList")).find((p) => p.facilityId === facilityId && p.code === code);
}

export function updatePrice(priceId: ID, priceKobo: Kobo): PriceListItem {
  const user = assertCan("price-list", "update");
  if (!Number.isInteger(priceKobo) || priceKobo < 0) throw new RuleError("Price must be a whole number of kobo, zero or more.");
  const item = findRecord("priceList", priceId);
  if (!item) throw new NotFoundError("Price", priceId);
  assertFacilityAccess(user, item.facilityId, "That price");
  const updated = updateRecord("priceList", priceId, { priceKobo }, user.id);
  logAudit({ action: "update", resourceType: "ChargeItemDefinition", resourceId: priceId, facilityId: updated.facilityId, summary: `Changed price of ${updated.name} to ${formatNaira(priceKobo)}` });
  return updated;
}

// ─── Posting charges (used by other modules) ────────────────────────────

export interface ChargeInput {
  patientId: ID;
  facilityId: ID;
  encounterId?: ID;
  category: ChargeCategory;
  code: string;
  description: string;
  quantity?: number;
  /** Defaults to the facility price list */
  unitPriceKobo?: Kobo;
  sourceType?: InvoiceLine["sourceType"];
  sourceId?: ID;
}

/** The tariff in force for a payer today, if it has one. */
export function activeTariff(payerId: ID): PayerTariff | undefined {
  const today = nowIso().slice(0, 10);
  return activeOnly(listRecords("tariffs"))
    .filter((t) => t.payerId === payerId && t.effectiveFrom <= today)
    .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0];
}

function planFor(invoice: Pick<Invoice, "coverageId">) {
  const coverage = invoice.coverageId ? findRecord("coverages", invoice.coverageId) : undefined;
  const plan = coverage ? findRecord("insurancePlans", coverage.planId) : undefined;
  return { coverage, plan };
}

function nextInvoiceNumber(facilityId: ID): string {
  const facility = findRecord("facilities", facilityId)!;
  const count = listRecords("invoices").filter((i) => i.facilityId === facilityId).length;
  return `${facility.code}-INV-${pad(5001 + count, 6)}`;
}

/** The open invoice for this encounter (or, without an encounter, today's open invoice), created if needed. */
function openInvoiceFor(input: ChargeInput, actorId: ID): Invoice {
  const today = nowIso().slice(0, 10);
  const existing = listRecords("invoices").find(
    (i) =>
      i.patientId === input.patientId &&
      i.facilityId === input.facilityId &&
      i.invoiceStatus !== "void" &&
      (input.encounterId ? i.encounterId === input.encounterId : !i.encounterId && i.createdAt.slice(0, 10) === today && i.invoiceStatus !== "paid"),
  );
  if (existing) return existing;
  const coverage = activeOnly(listRecords("coverages")).find((c) => c.patientId === input.patientId && c.coverageStatus === "active");
  return insertRecord(
    "invoices",
    {
      resourceType: "Invoice",
      facilityId: input.facilityId,
      invoiceNumber: nextInvoiceNumber(input.facilityId),
      patientId: input.patientId,
      encounterId: input.encounterId,
      coverageId: coverage?.id,
      lines: [],
      totalKobo: 0,
      patientShareKobo: 0,
      insuranceShareKobo: 0,
      paidKobo: 0,
      invoiceStatus: "issued",
      issuedAt: nowIso(),
    },
    actorId,
    "inv",
  );
}

/**
 * Add a charge to the patient's invoice and work out who pays it.
 * No permission check here: the action that caused the charge was already checked.
 */
export function postCharge(input: ChargeInput, actorId: ID): { invoice: Invoice; line: InvoiceLine } {
  const invoice = openInvoiceFor(input, actorId);
  const { coverage, plan } = planFor(invoice);
  const listPriceKobo = input.unitPriceKobo ?? priceFor(input.facilityId, input.code)?.priceKobo;
  if (listPriceKobo === undefined) throw new RuleError(`No price is set for ${input.description} at this facility.`);
  const tariff = coverage ? activeTariff(coverage.payerId) : undefined;
  const payerCode = coverage ? findRecord("payers", coverage.payerId)?.code : undefined;
  // The HMO's agreed price and drug list decide the price and who pays
  const priced = priceLine({ category: input.category, code: input.code, listPriceKobo, fixedPrice: input.unitPriceKobo !== undefined }, coverage, plan, tariff, payerCode);
  const quantity = input.quantity ?? 1;
  const line: InvoiceLine = {
    id: newId("line"),
    category: input.category,
    code: input.code,
    description: input.description,
    quantity,
    ...priced,
    totalKobo: priced.unitPriceKobo * quantity,
    sourceType: input.sourceType,
    sourceId: input.sourceId,
    addedAt: nowIso(),
  };
  const next = computeInvoiceTotals({ ...invoice, lines: [...invoice.lines, line] }, plan);
  const saved = updateRecord("invoices", invoice.id, next, actorId);
  return { invoice: saved, line };
}

/**
 * Cancel a charge by adding a matching negative line (we never erase billing
 * history). Used when an order is cancelled.
 */
export function reverseCharge(sourceType: NonNullable<InvoiceLine["sourceType"]>, sourceId: ID, actorId: ID, reason: string): void {
  const invoice = listRecords("invoices").find((i) => i.lines.some((l) => l.sourceType === sourceType && l.sourceId === sourceId));
  if (!invoice) return;
  const original = invoice.lines.find((l) => l.sourceType === sourceType && l.sourceId === sourceId && l.totalKobo > 0)!;
  const alreadyReversed = invoice.lines.some((l) => l.sourceId === sourceId && l.totalKobo < 0);
  if (alreadyReversed) return;
  const reversal: InvoiceLine = { ...original, id: newId("line"), description: `Reversal: ${original.description} (${reason})`, quantity: -original.quantity, totalKobo: -original.totalKobo, addedAt: nowIso() };
  const { plan } = planFor(invoice);
  updateRecord("invoices", invoice.id, computeInvoiceTotals({ ...invoice, lines: [...invoice.lines, reversal] }, plan), actorId);
}

// ─── Invoices ───────────────────────────────────────────────────────────

export interface InvoiceFilter {
  scope?: FacilityScope;
  patientId?: ID;
  status?: InvoiceStatus;
  /** Only invoices with something left for the patient to pay */
  outstandingOnly?: boolean;
}

export function getInvoices(filter: InvoiceFilter = {}): Invoice[] {
  assertCan("billing", "view");
  const ids = resolveScope(filter.scope);
  return activeOnly(listRecords("invoices"))
    .filter((i) => inFacilities(i.facilityId, ids))
    .filter((i) => !filter.patientId || i.patientId === filter.patientId)
    .filter((i) => !filter.status || i.invoiceStatus === filter.status)
    .filter((i) => !filter.outstandingOnly || balanceDue(i) > 0)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getInvoice(id: ID): Invoice {
  const user = assertCan("billing", "view");
  const invoice = findRecord("invoices", id);
  if (!invoice) throw new NotFoundError("Invoice", id);
  assertFacilityAccess(user, invoice.facilityId, "This bill");
  logAudit({ action: "read", resourceType: "Invoice", resourceId: id, patientId: invoice.patientId, facilityId: invoice.facilityId, summary: `Viewed invoice ${invoice.invoiceNumber}` });
  return invoice;
}

export function voidInvoice(id: ID, reason: string): Invoice {
  const user = assertCan("billing", "update");
  ({ reason } = voidReasonSchema.parse({ reason }));
  const invoice = findRecord("invoices", id);
  if (!invoice) throw new NotFoundError("Invoice", id);
  assertFacilityAccess(user, invoice.facilityId, "This bill");
  if (invoice.invoiceStatus === "void") throw new RuleError("This bill is already void.");
  if (invoice.paidKobo > 0) throw new RuleError("This invoice has payments. Refund them before voiding.");
  const updated = updateRecord("invoices", id, { invoiceStatus: "void" }, user.id);
  logAudit({ action: "status-change", resourceType: "Invoice", resourceId: id, patientId: invoice.patientId, facilityId: invoice.facilityId, reason, summary: `Voided invoice ${invoice.invoiceNumber}` });
  return updated;
}

/**
 * Cashier adds a price-list item to an existing bill (e.g. medical report fee).
 * The HMO/patient split is worked out like any other line.
 */
export function addInvoiceItem(invoiceId: ID, input: { priceItemId: ID; quantity: number | string }): Invoice {
  const user = assertCan("billing", "update");
  const data = invoiceItemSchema.parse(input);
  const invoice = findRecord("invoices", invoiceId);
  if (!invoice) throw new NotFoundError("Invoice", invoiceId);
  assertFacilityAccess(user, invoice.facilityId, "This bill");
  if (invoice.invoiceStatus === "void") throw new RuleError("This bill has been voided.");
  const item = findRecord("priceList", data.priceItemId);
  if (!item || item.facilityId !== invoice.facilityId) throw new RuleError("Choose an item from this facility's price list.");
  const { coverage, plan } = planFor(invoice);
  const tariff = coverage ? activeTariff(coverage.payerId) : undefined;
  const priced = priceLine({ category: item.category, code: item.code, listPriceKobo: item.priceKobo, fixedPrice: false }, coverage, plan, tariff, coverage ? findRecord("payers", coverage.payerId)?.code : undefined);
  const line: InvoiceLine = {
    id: newId("line"),
    category: item.category,
    code: item.code,
    description: item.name,
    quantity: data.quantity,
    ...priced,
    totalKobo: priced.unitPriceKobo * data.quantity,
    addedAt: nowIso(),
  };
  const saved = updateRecord("invoices", invoiceId, computeInvoiceTotals({ ...invoice, lines: [...invoice.lines, line] }, plan), user.id);
  logAudit({ action: "update", resourceType: "Invoice", resourceId: invoiceId, patientId: invoice.patientId, facilityId: invoice.facilityId, summary: `Added ${item.name} × ${data.quantity} to ${invoice.invoiceNumber}` });
  return saved;
}

// ─── Payments ───────────────────────────────────────────────────────────

/** Take a full or part payment and issue a receipt. */
export function recordPayment(invoiceId: ID, input: PaymentInput): Payment {
  const user = assertCan("payments", "create");
  const data = paymentSchema.parse(input);
  const invoice = findRecord("invoices", invoiceId);
  if (!invoice) throw new NotFoundError("Invoice", invoiceId);
  assertFacilityAccess(user, invoice.facilityId, "This bill");
  if (invoice.invoiceStatus === "void") throw new RuleError("This invoice has been voided.");
  const due = balanceDue(invoice);
  if (due === 0) throw new RuleError("Nothing is left to pay on this bill.");
  if (data.amountKobo > due) throw new RuleError(`The balance is only ${formatNaira(due)}.`);

  const facility = findRecord("facilities", invoice.facilityId)!;
  const count = listRecords("payments").filter((p) => p.facilityId === invoice.facilityId).length;
  const payment = insertRecord(
    "payments",
    {
      facilityId: invoice.facilityId,
      invoiceId,
      patientId: invoice.patientId,
      amountKobo: data.amountKobo,
      method: data.method,
      receiptNumber: `${facility.code}-RCT-${pad(8001 + count, 6)}`,
      reference: data.reference,
      receivedBy: user.id,
      receivedAt: nowIso(),
    },
    user.id,
    "pay",
  );
  const { plan } = planFor(invoice);
  updateRecord("invoices", invoiceId, computeInvoiceTotals({ ...invoice, paidKobo: invoice.paidKobo + data.amountKobo }, plan), user.id);
  logAudit({ action: "create", resourceType: "Payment", resourceId: payment.id, patientId: invoice.patientId, facilityId: invoice.facilityId, summary: `Received ${formatNaira(data.amountKobo)} by ${data.method} (receipt ${payment.receiptNumber})` });
  return payment;
}

export function getPayments(filter: { scope?: FacilityScope; invoiceId?: ID; patientId?: ID; date?: string } = {}): Payment[] {
  assertCan("billing", "view");
  const ids = resolveScope(filter.scope);
  return activeOnly(listRecords("payments"))
    .filter((p) => inFacilities(p.facilityId, ids))
    .filter((p) => !filter.invoiceId || p.invoiceId === filter.invoiceId)
    .filter((p) => !filter.patientId || p.patientId === filter.patientId)
    .filter((p) => !filter.date || p.receivedAt.startsWith(filter.date))
    .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
}

export interface OutstandingBalance {
  patient: Patient;
  invoices: Invoice[];
  balanceKobo: Kobo;
}

/** Patients who still owe money, biggest balance first. */
export function getOutstandingBalances(scope?: FacilityScope): OutstandingBalance[] {
  const invoices = getInvoices({ scope, outstandingOnly: true });
  const byPatient = new Map<ID, Invoice[]>();
  for (const invoice of invoices) byPatient.set(invoice.patientId, [...(byPatient.get(invoice.patientId) ?? []), invoice]);
  return [...byPatient.entries()]
    .map(([patientId, list]) => ({ patient: findRecord("patients", patientId)!, invoices: list, balanceKobo: sumKobo(list.map(balanceDue)) }))
    .sort((a, b) => b.balanceKobo - a.balanceKobo);
}
