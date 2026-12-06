/**
 * Insurance claims built from past invoices of insured patients, spread
 * across every status (draft, submitted, queried, approved, rejected, paid),
 * plus pre-authorisations in each state.
 */
import type { ClaimHistoryEntry, ClaimItem, ClaimStatus, Coding, InvoiceLine, ISODateTime } from "@/lib/types";
import { findDrug } from "@/lib/codes/atc";
import { icd10 } from "@/lib/codes/icd10";
import { findImagingTest, imagingCoding } from "@/lib/codes/procedures";
import { lineShares } from "@/lib/data/billing-math";
import { pad } from "@/lib/utils/ids";
import { sumKobo } from "@/lib/utils/money";
import { addDaysIso, addMinutesIso } from "@/lib/utils/time";
import { daysAgo, nextId, nextNumber, stamp, type SeedContext } from "./context";
import { priceOf } from "./charges";

/** The order statuses are handed out in, so every status appears at least twice. */
const STATUS_CYCLE: ClaimStatus[] = ["paid", "approved", "submitted", "queried", "rejected", "draft", "paid", "submitted", "approved", "paid"];

const QUERY_NOTES = [
  "Please attach the laboratory result supporting the diagnosis.",
  "Pre-authorisation code missing for this service. Please provide.",
  "Drug quantity is above the plan's limit. Please justify.",
];
const REJECT_NOTES = ["Service not covered under the enrollee's plan.", "Claim submitted after the 90-day window.", "Enrollee ID does not match our records."];

/** A FHIR Coding for an invoice line, in the code system that suits its category. */
function lineCoding(line: InvoiceLine): Coding {
  switch (line.category) {
    case "laboratory":
      return { system: "LOINC", code: line.code, display: line.description };
    case "drug": {
      const drug = findDrug(line.code);
      return { system: "ATC", code: drug?.atcCode ?? line.code, display: line.description };
    }
    case "imaging":
    case "procedure":
      return { system: "CPT", code: line.code, display: line.description };
    default:
      return { system: "LOCAL", code: line.code, display: line.description };
  }
}

/** Never put an event in the future. */
function notAfterNow(ctx: SeedContext, iso: ISODateTime): ISODateTime {
  return iso > ctx.now.toISOString() ? ctx.now.toISOString() : iso;
}

export function seedClaims(ctx: SeedContext): void {
  const todayStart = daysAgo(ctx, 0, "00:00");
  const candidates = ctx.db.invoices.filter((invoice) => {
    const encounter = ctx.db.encounters.find((e) => e.id === invoice.encounterId);
    return invoice.coverageId && invoice.insuranceShareKobo > 0 && encounter?.encounterStatus === "finished" && encounter.periodStart < todayStart;
  });

  candidates.forEach((invoice, index) => {
    const status = STATUS_CYCLE[index % STATUS_CYCLE.length];
    const coverage = ctx.db.coverages.find((c) => c.id === invoice.coverageId)!;
    const plan = ctx.db.insurancePlans.find((p) => p.id === coverage.planId);
    const payer = ctx.db.payers.find((p) => p.id === coverage.payerId)!;
    const encounter = ctx.db.encounters.find((e) => e.id === invoice.encounterId)!;
    const reviewer = ctx.db.practitioners.find((p) => p.role === "hmo-rep" && p.payerId === payer.id);
    const officer = ctx.db.practitioners.find((p) => p.role === "cashier" && p.facilityIds.includes(invoice.facilityId)) ?? ctx.db.practitioners.find((p) => p.role === "facility-admin")!;

    const items: ClaimItem[] = invoice.lines
      .filter((line) => line.payer === "insurance")
      .map((line, i) => {
        const net = lineShares(line, plan).insurance;
        return { sequence: i + 1, code: lineCoding(line), quantity: line.quantity, unitPriceKobo: line.unitPriceKobo, netKobo: net };
      })
      .filter((item) => item.netKobo > 0);
    if (items.length === 0) return;
    const totalKobo = sumKobo(items.map((i) => i.netKobo));

    const createdAt = notAfterNow(ctx, addDaysIso(encounter.periodEnd ?? encounter.periodStart, 1));
    const submittedAt = notAfterNow(ctx, addDaysIso(createdAt, 1));
    const reviewedAt = notAfterNow(ctx, addDaysIso(submittedAt, 2));
    const paidAt = notAfterNow(ctx, addDaysIso(reviewedAt, 3));
    const reviewerId = reviewer?.id ?? "system";

    const history: ClaimHistoryEntry[] = [{ status: "draft", at: createdAt, by: officer.id }];
    if (status !== "draft") history.push({ status: "submitted", at: submittedAt, by: officer.id });
    const queryNote = ctx.rng.pick(QUERY_NOTES);
    const rejectNote = ctx.rng.pick(REJECT_NOTES);
    if (status === "queried") history.push({ status: "queried", at: reviewedAt, by: reviewerId, note: queryNote });
    if (status === "rejected") history.push({ status: "rejected", at: reviewedAt, by: reviewerId, note: rejectNote });
    if (status === "approved" || status === "paid") history.push({ status: "approved", at: reviewedAt, by: reviewerId });
    if (status === "paid") history.push({ status: "paid", at: paidAt, by: reviewerId, note: "Paid by bank transfer" });

    const claimId = nextId(ctx, "clm");
    const preAuth = ctx.db.preAuthorisations.find((p) => p.encounterId === encounter.id && p.preAuthStatus === "approved");
    ctx.db.claims.push({
      id: claimId,
      resourceType: "Claim",
      ...stamp(invoice.facilityId, createdAt, officer.id),
      updatedAt: history[history.length - 1].at,
      claimNumber: `CLM-${payer.code}-${pad(nextNumber(ctx, `clm-${payer.id}`) + 700, 5)}`,
      patientId: invoice.patientId,
      coverageId: coverage.id,
      payerId: payer.id,
      encounterId: encounter.id,
      invoiceId: invoice.id,
      preAuthCode: preAuth?.authCode,
      diagnosis: ctx.db.conditions.filter((c) => c.encounterId === encounter.id).map((c) => c.code),
      items,
      totalKobo,
      claimStatus: status,
      submittedAt: status === "draft" ? undefined : submittedAt,
      history,
    });

    if (status === "queried" || status === "rejected" || status === "approved" || status === "paid") {
      // Some approvals are partial: the HMO trims one line
      const partial = status !== "queried" && status !== "rejected" && items.length > 2 && ctx.rng.chance(0.3);
      const approvedKobo = status === "queried" || status === "rejected" ? 0 : partial ? totalKobo - items[items.length - 1].netKobo : totalKobo;
      ctx.db.claimResponses.push({
        id: nextId(ctx, "clr"),
        resourceType: "ClaimResponse",
        ...stamp(invoice.facilityId, reviewedAt, reviewerId),
        claimId,
        payerId: payer.id,
        outcome: status === "queried" ? "queried" : status === "rejected" ? "rejected" : partial ? "partly-approved" : "approved",
        approvedKobo,
        note: status === "queried" ? queryNote : status === "rejected" ? rejectNote : partial ? "Last item not covered under plan." : undefined,
        reviewerId,
        reviewedAt,
        paymentRef: status === "paid" ? `${payer.code}-PMT-${ctx.rng.int(100_000, 999_999)}` : undefined,
        paidAt: status === "paid" ? paidAt : undefined,
      });
      if (approvedKobo > 0) {
        const index = ctx.db.coverages.findIndex((c) => c.id === coverage.id);
        ctx.db.coverages[index] = { ...ctx.db.coverages[index], usedKobo: ctx.db.coverages[index].usedKobo + approvedKobo };
      }
    }
  });

  seedExtraPreAuths(ctx);
}

/** Payer ids used for the extra pre-authorisations below. */
type PayerId = "pay-zuma" | "pay-nhia" | "pay-lagoon" | "pay-harmattan";

/** Pre-authorisations waiting, queried and denied, for the HMO review screen. */
function seedExtraPreAuths(ctx: SeedContext): void {
  const plans: { payerType: PayerId; imagingId: string; status: "requested" | "queried" | "denied"; note?: string; icd: string }[] = [
    { payerType: "pay-zuma", imagingId: "img-ct-abd", status: "requested", icd: "K29.7" },
    { payerType: "pay-nhia", imagingId: "img-ct-head", status: "queried", icd: "I10", note: "Please send the clinical notes and reason a CT scan is needed now." },
    { payerType: "pay-lagoon", imagingId: "img-mri-lspine", status: "denied", icd: "M54.5", note: "MRI for simple back pain is not covered without 6 weeks of failed treatment." },
    { payerType: "pay-harmattan", imagingId: "img-ct-abd", status: "requested", icd: "K80.2" },
  ];
  for (const plan of plans) {
    const coverage = ctx.db.coverages.find(
      (c) => c.payerId === plan.payerType && !ctx.db.preAuthorisations.some((p) => p.coverageId === c.id),
    );
    if (!coverage) continue;
    const encounter = [...ctx.db.encounters].reverse().find((e) => e.patientId === coverage.patientId && e.facilityId !== "fac-ofa");
    if (!encounter) continue;
    const test = findImagingTest(plan.imagingId)!;
    const amountKobo = priceOf(ctx, encounter.facilityId, test.code);
    const requestedAt = notAfterNow(ctx, addMinutesIso(encounter.periodStart, 60));
    const rep = ctx.db.practitioners.find((p) => p.role === "hmo-rep" && p.payerId === coverage.payerId);
    ctx.db.preAuthorisations.push({
      id: nextId(ctx, "pa"),
      ...stamp(encounter.facilityId, requestedAt, encounter.practitionerId),
      patientId: coverage.patientId,
      coverageId: coverage.id,
      payerId: coverage.payerId,
      encounterId: encounter.id,
      services: [{ code: imagingCoding(test), amountKobo }],
      totalKobo: amountKobo,
      diagnosis: [icd10(plan.icd)],
      preAuthStatus: plan.status,
      requestedBy: encounter.practitionerId,
      requestedAt,
      respondedBy: plan.status === "requested" ? undefined : (rep?.id ?? "system"),
      respondedAt: plan.status === "requested" ? undefined : notAfterNow(ctx, addMinutesIso(requestedAt, 180)),
      responseNote: plan.note,
    });
  }
}
