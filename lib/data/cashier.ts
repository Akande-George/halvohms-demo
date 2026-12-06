/**
 * Ready-to-show data for the Billing pages: the cashier's desk (bills to
 * collect and today's takings), one bill with its lines and payments, and
 * a receipt. The actions themselves are in billing.ts.
 */
import type { FacilityScope, ID, Invoice, Kobo, Payment, PaymentMethod } from "@/lib/types";
import { can } from "@/lib/permissions";
import { sumKobo } from "@/lib/utils/money";
import { lagosDate } from "@/lib/utils/time";
import { assertCan, assertFacilityAccess, inFacilities, resolveScope } from "./access";
import { balanceDue, getInvoice, getInvoices } from "./billing";
import { getHospitalProfile } from "./demo-setup";
import { NotFoundError } from "./errors";
import { patientBrief, type PatientBrief } from "./front-office";
import { activeOnly, findRecord, listRecords } from "./records";
import { requireUser } from "./session";
import { staffName } from "./staff";

const DAY = 86_400_000;
const staff = (id?: ID) => {
  const p = id ? findRecord("practitioners", id) : undefined;
  return p ? staffName(p) : "";
};

/** Name of the HMO or NHIA scheme on the bill, if any. */
function payerOf(invoice: Invoice): string | undefined {
  const coverage = invoice.coverageId ? findRecord("coverages", invoice.coverageId) : undefined;
  return coverage ? findRecord("payers", coverage.payerId)?.name : undefined;
}

export interface BillRow {
  invoice: Invoice;
  patient: PatientBrief;
  payerName?: string;
  balanceKobo: Kobo;
  /** Days since the bill was opened */
  ageDays: number;
  /** Still admitted or visit still open: more charges may come */
  stillOpen: boolean;
}

export interface TakingsRow {
  payment: Payment;
  patientName: string;
  invoiceNumber: string;
  cashier: string;
}

export interface BillingDesk {
  bills: BillRow[];
  takings: TakingsRow[];
  totals: {
    collectedTodayKobo: Kobo;
    byMethod: Record<"cash" | "pos" | "bank-transfer", Kobo>;
    outstandingKobo: Kobo;
    openBills: number;
    /** Owed by HMOs/NHIA on today's bills (collected through claims) */
    insuranceTodayKobo: Kobo;
  };
}

/** The cashier's desk: bills with a balance (biggest and oldest first) and today's payments. */
export function getBillingDesk(scope?: FacilityScope, search = ""): BillingDesk {
  assertCan("billing", "view");
  const now = Date.now();
  const today = lagosDate();
  const q = search.trim().toLowerCase();

  const bills = getInvoices({ scope, outstandingOnly: true })
    .map((invoice) => {
      const patient = findRecord("patients", invoice.patientId)!;
      const encounter = invoice.encounterId ? findRecord("encounters", invoice.encounterId) : undefined;
      return {
        invoice,
        patient: patientBrief(patient, invoice.facilityId),
        payerName: payerOf(invoice),
        balanceKobo: balanceDue(invoice),
        ageDays: Math.floor((now - Date.parse(invoice.createdAt)) / DAY),
        stillOpen: !!encounter && encounter.encounterStatus !== "finished" && encounter.encounterStatus !== "cancelled",
      };
    })
    .filter((b) => !q || b.patient.name.toLowerCase().includes(q) || b.invoice.invoiceNumber.toLowerCase().includes(q) || (b.patient.mrn ?? "").toLowerCase().includes(q));

  const ids = resolveScope(scope);
  const payments = activeOnly(listRecords("payments"))
    .filter((p) => inFacilities(p.facilityId, ids) && lagosDate(p.receivedAt) === today)
    .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
  const takings = payments.map((payment) => {
    const patient = findRecord("patients", payment.patientId)!;
    return { payment, patientName: patientBrief(patient, payment.facilityId).name, invoiceNumber: findRecord("invoices", payment.invoiceId)?.invoiceNumber ?? "", cashier: staff(payment.receivedBy) };
  });
  const byMethod = { cash: 0, pos: 0, "bank-transfer": 0 };
  for (const p of payments) if (p.method !== "insurance") byMethod[p.method] += p.amountKobo;
  const todaysInvoices = getInvoices({ scope }).filter((i) => lagosDate(i.createdAt) === today);

  return {
    bills: bills.sort((a, b) => b.balanceKobo - a.balanceKobo),
    takings,
    totals: {
      collectedTodayKobo: sumKobo(payments.map((p) => p.amountKobo)),
      byMethod,
      outstandingKobo: sumKobo(bills.map((b) => b.balanceKobo)),
      openBills: bills.length,
      insuranceTodayKobo: sumKobo(todaysInvoices.map((i) => i.insuranceShareKobo)),
    },
  };
}

export interface BillView {
  invoice: Invoice;
  patient: PatientBrief;
  facilityName: string;
  payerName?: string;
  enrolleeId?: string;
  balanceKobo: Kobo;
  visitReason?: string;
  payments: (Payment & { cashier: string })[];
  can: { pay: boolean; addItem: boolean; void: boolean };
}

/** One bill with its payments. Opening it is audited (getInvoice). */
export function getBillView(invoiceId: ID): BillView {
  const invoice = getInvoice(invoiceId);
  const user = requireUser();
  const patient = findRecord("patients", invoice.patientId)!;
  const coverage = invoice.coverageId ? findRecord("coverages", invoice.coverageId) : undefined;
  const open = invoice.invoiceStatus !== "void";
  return {
    invoice,
    patient: patientBrief(patient, invoice.facilityId),
    facilityName: findRecord("facilities", invoice.facilityId)?.name ?? "",
    payerName: payerOf(invoice),
    enrolleeId: coverage?.enrolleeId,
    balanceKobo: balanceDue(invoice),
    visitReason: invoice.encounterId ? findRecord("encounters", invoice.encounterId)?.reason : undefined,
    payments: activeOnly(listRecords("payments"))
      .filter((p) => p.invoiceId === invoiceId)
      .sort((a, b) => a.receivedAt.localeCompare(b.receivedAt))
      .map((p) => ({ ...p, cashier: staff(p.receivedBy) })),
    can: {
      pay: open && balanceDue(invoice) > 0 && can(user.role, "payments", "create"),
      addItem: open && can(user.role, "billing", "update"),
      void: open && invoice.paidKobo === 0 && can(user.role, "billing", "update"),
    },
  };
}

export interface Receipt {
  payment: Payment;
  hospitalName: string;
  facilityName: string;
  facilityAddress: string;
  patientName: string;
  mrn?: string;
  invoiceNumber: string;
  invoiceTotalKobo: Kobo;
  insuranceShareKobo: Kobo;
  /** What the patient still owed after this payment */
  balanceAfterKobo: Kobo;
  cashier: string;
}

export const PAYMENT_METHOD: Record<PaymentMethod, string> = { cash: "Cash", pos: "POS (card)", "bank-transfer": "Bank transfer", insurance: "Insurance" };

/** Everything printed on a receipt. */
export function getReceipt(paymentId: ID): Receipt {
  const user = assertCan("billing", "view");
  const payment = findRecord("payments", paymentId);
  if (!payment) throw new NotFoundError("Receipt", paymentId);
  assertFacilityAccess(user, payment.facilityId, "This receipt");
  const invoice = findRecord("invoices", payment.invoiceId)!;
  const facility = findRecord("facilities", payment.facilityId)!;
  const patient = findRecord("patients", payment.patientId)!;
  // Paid up to and including this payment (receipts are in time order)
  const paidSoFar = sumKobo(
    activeOnly(listRecords("payments"))
      .filter((p) => p.invoiceId === invoice.id && p.receivedAt <= payment.receivedAt)
      .map((p) => p.amountKobo),
  );
  return {
    payment,
    hospitalName: getHospitalProfile().name,
    facilityName: facility.name,
    facilityAddress: [facility.address?.line, facility.address?.city, facility.address?.state].filter(Boolean).join(", "),
    patientName: patientBrief(patient, facility.id).name,
    mrn: patientBrief(patient, facility.id).mrn,
    invoiceNumber: invoice.invoiceNumber,
    invoiceTotalKobo: invoice.totalKobo,
    insuranceShareKobo: invoice.insuranceShareKobo,
    balanceAfterKobo: Math.max(0, invoice.patientShareKobo - paidSoFar),
    cashier: staff(payment.receivedBy),
  };
}
