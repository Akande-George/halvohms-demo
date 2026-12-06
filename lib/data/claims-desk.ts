/**
 * Ready-to-show data for the Insurance pages: the claims desk (claims, bills
 * ready to claim, pre-authorisations, reconciliation) and one claim with its
 * story. The actions themselves are in insurance.ts.
 *
 * The same screens serve both sides: hospital staff see their facilities,
 * HMO reps see only their own payer's enrollees, across facilities.
 */
import type { Claim, ClaimHistoryEntry, ClaimResponse, ClaimStatus, FacilityScope, ID, Invoice, Kobo, PreAuthorisation } from "@/lib/types";
import { can } from "@/lib/permissions";
import { sumKobo } from "@/lib/utils/money";
import { daysUntil } from "@/lib/utils/time";
import { inFacilities, payerRestriction, resolveScope } from "./access";
import { benefitFor } from "./billing-math";
import { patientBrief, type PatientBrief } from "./front-office";
import { claimBlocker, getClaim, getClaims, getPreAuthorisations, getReconciliation, type PayerReconciliation } from "./insurance";
import { activeOnly, findRecord, listRecords } from "./records";
import { requireUser } from "./session";
import { staffName } from "./staff";

const staff = (id?: ID) => {
  const p = id ? findRecord("practitioners", id) : undefined;
  return p ? staffName(p) : id === "system" ? "HMO system" : "";
};
const payerName = (id: ID) => findRecord("payers", id)?.name ?? "Unknown payer";
const facilityName = (id: ID) => findRecord("facilities", id)?.name ?? "";

function briefFor(patientId: ID, facilityId: ID): PatientBrief {
  const patient = findRecord("patients", patientId);
  return patient ? patientBrief(patient, facilityId) : { id: patientId, name: "Unknown patient", age: 0, gender: "unknown", hasAllergies: false };
}

/** What the HMO has approved on a claim so far (0 until decided). */
function approvedFor(claimId: ID, responses: ClaimResponse[]): Kobo {
  return sumKobo(responses.filter((r) => r.claimId === claimId).map((r) => r.approvedKobo));
}

export interface ClaimRow {
  claim: Claim;
  patient: PatientBrief;
  payerName: string;
  facilityName: string;
  approvedKobo: Kobo;
  /** Days since it was last sent to the HMO */
  waitingDays: number;
}

export interface ReadyRow {
  invoice: Invoice;
  patient: PatientBrief;
  payerName: string;
  /** Why it cannot be claimed yet, e.g. "visit still open" */
  blocker?: string;
}

export interface PreAuthRow {
  preAuth: PreAuthorisation;
  patient: PatientBrief;
  payerName: string;
  facilityName: string;
  requestedBy: string;
}

export interface InsuranceDesk {
  /** Set for HMO reps: the payer whose records they see */
  payerName?: string;
  can: { claims: boolean; createClaim: boolean; reviewClaims: boolean; preauth: boolean; requestPreauth: boolean; decidePreauth: boolean };
  claims: ClaimRow[];
  ready: ReadyRow[];
  preauths: PreAuthRow[];
  reconciliation: PayerReconciliation[];
  totals: {
    awaitingReviewKobo: Kobo;
    awaitingReviewCount: number;
    queriedCount: number;
    approvedUnpaidKobo: Kobo;
    paidLast30Kobo: Kobo;
    /** HMO reps: requests to decide. Hospital: queries to answer. */
    preauthWaiting: number;
  };
}

/** Everything on the Insurance page, filtered to what this role may see. */
export function getInsuranceDesk(scope: FacilityScope): InsuranceDesk {
  const user = requireUser();
  const role = user.role;
  const own = payerRestriction(user);
  const allowed = {
    claims: can(role, "claims", "view"),
    createClaim: can(role, "claims", "create"),
    reviewClaims: can(role, "claim-review", "approve"),
    preauth: can(role, "preauth", "view"),
    requestPreauth: can(role, "preauth", "create"),
    decidePreauth: can(role, "preauth", "approve"),
  };
  const responses = activeOnly(listRecords("claimResponses"));

  const claims: ClaimRow[] = allowed.claims
    ? getClaims({ scope }).map((claim) => {
        const sentAt = [...claim.history].reverse().find((h) => h.status === "submitted")?.at ?? claim.createdAt;
        return {
          claim,
          patient: briefFor(claim.patientId, claim.facilityId),
          payerName: payerName(claim.payerId),
          facilityName: facilityName(claim.facilityId),
          approvedKobo: approvedFor(claim.id, responses),
          waitingDays: Math.max(0, -daysUntil(sentAt)),
        };
      })
    : [];

  // Bills with an HMO share that have no live claim yet (hospital side only)
  const ids = own ? [] : resolveScope(scope);
  const liveClaims = activeOnly(listRecords("claims")).filter((c) => c.claimStatus !== "rejected");
  const ready: ReadyRow[] = allowed.createClaim
    ? activeOnly(listRecords("invoices"))
        .filter((i) => inFacilities(i.facilityId, ids) && i.coverageId && i.insuranceShareKobo > 0 && i.invoiceStatus !== "void")
        .filter((i) => !liveClaims.some((c) => c.invoiceId === i.id))
        .map((invoice) => {
          const coverage = findRecord("coverages", invoice.coverageId!);
          return { invoice, patient: briefFor(invoice.patientId, invoice.facilityId), payerName: coverage ? payerName(coverage.payerId) : "", blocker: claimBlocker(invoice) };
        })
        // Claimable bills first, then oldest first
        .sort((a, b) => Number(!!a.blocker) - Number(!!b.blocker) || a.invoice.createdAt.localeCompare(b.invoice.createdAt))
    : [];

  const preauths: PreAuthRow[] = allowed.preauth
    ? getPreAuthorisations({ scope }).map((preAuth) => ({
        preAuth,
        patient: briefFor(preAuth.patientId, preAuth.facilityId),
        payerName: payerName(preAuth.payerId),
        facilityName: facilityName(preAuth.facilityId),
        requestedBy: staff(preAuth.requestedBy),
      }))
    : [];

  const of = (status: ClaimStatus) => claims.filter((c) => c.claim.claimStatus === status);
  return {
    payerName: own ? payerName(own) : undefined,
    can: allowed,
    claims,
    ready,
    preauths,
    reconciliation: allowed.claims ? getReconciliation(scope) : [],
    totals: {
      awaitingReviewKobo: sumKobo(of("submitted").map((c) => c.claim.totalKobo)),
      awaitingReviewCount: of("submitted").length,
      queriedCount: of("queried").length,
      approvedUnpaidKobo: sumKobo(of("approved").map((c) => c.approvedKobo)),
      paidLast30Kobo: sumKobo(
        of("paid")
          .filter((c) => -daysUntil(c.claim.history.at(-1)!.at) < 30)
          .map((c) => c.approvedKobo),
      ),
      preauthWaiting: preauths.filter((p) => p.preAuth.preAuthStatus === (own ? "requested" : "queried")).length,
    },
  };
}

export interface ClaimStep extends ClaimHistoryEntry {
  byName: string;
}

export interface ClaimView {
  claim: Claim;
  patient: PatientBrief;
  payerName: string;
  planName: string;
  enrolleeId: string;
  facilityName: string;
  invoiceNumber?: string;
  visitReason?: string;
  responses: (ClaimResponse & { reviewerName: string })[];
  history: ClaimStep[];
  approvedKobo: Kobo;
  /** Things the HMO is likely to query, e.g. a missing pre-authorisation code */
  warnings: string[];
  can: { editDiagnosis: boolean; submit: boolean; review: boolean; markPaid: boolean; openBill: boolean };
}

/** One claim with its people, decisions and warnings. */
export function getClaimView(claimId: ID): ClaimView {
  const user = requireUser();
  const { claim, responses } = getClaim(claimId);
  const coverage = findRecord("coverages", claim.coverageId);
  const plan = coverage ? findRecord("insurancePlans", coverage.planId) : undefined;
  const invoice = claim.invoiceId ? findRecord("invoices", claim.invoiceId) : undefined;
  const encounter = claim.encounterId ? findRecord("encounters", claim.encounterId) : undefined;
  const open = claim.claimStatus === "draft" || claim.claimStatus === "queried";

  const warnings: string[] = [];
  if (claim.diagnosis.length === 0) warnings.push("No ICD-10 diagnosis yet. HMOs reject claims without one.");
  // Services the plan only pays for with a pre-authorisation code
  const needsCode = [...new Set((invoice?.lines ?? []).filter((l) => l.payer === "insurance" && benefitFor(plan, l.category)?.requiresPreAuth).map((l) => l.category))];
  if (needsCode.length && !claim.preAuthCode) warnings.push(`The plan needs a pre-authorisation code for ${needsCode.join(" and ")} services, and this claim has none.`);

  return {
    claim,
    patient: briefFor(claim.patientId, claim.facilityId),
    payerName: payerName(claim.payerId),
    planName: plan?.name ?? "",
    enrolleeId: coverage?.enrolleeId ?? "",
    facilityName: facilityName(claim.facilityId),
    invoiceNumber: invoice?.invoiceNumber,
    visitReason: encounter?.reason,
    responses: responses.map((r) => ({ ...r, reviewerName: staff(r.reviewerId) })),
    history: claim.history.map((h) => ({ ...h, byName: staff(h.by) })),
    approvedKobo: approvedFor(claim.id, responses),
    warnings: open ? warnings : [],
    can: {
      editDiagnosis: open && can(user.role, "claims", "update"),
      submit: open && can(user.role, "claims", "update"),
      review: claim.claimStatus === "submitted" && can(user.role, "claim-review", "approve"),
      markPaid: claim.claimStatus === "approved" && can(user.role, "claims", "update"),
      openBill: !!invoice && can(user.role, "billing", "view"),
    },
  };
}
