/**
 * Insurance (NHIA, HMOs, state schemes).
 *
 * Eligibility check → pre-authorisation (for services that need it) →
 * claim built from the invoice → submitted → HMO reviews
 * (approve / query / reject) → paid → reconciliation.
 *
 * HMO reps only ever see and act on their own payer's records.
 */
import type {
  ChargeCategory,
  Claim,
  ClaimResponse,
  ClaimStatus,
  Coding,
  Coverage,
  FacilityScope,
  ID,
  InsurancePlan,
  Kobo,
  Payer,
  PreAuthorisation,
  PreAuthStatus,
} from "@/lib/types";
import { pad } from "@/lib/utils/ids";
import { formatNaira, sumKobo } from "@/lib/utils/money";
import { daysUntil, lagosDate, nowIso } from "@/lib/utils/time";
import { assertCan, inFacilities, payerRestriction, requireFacility, resolveScope } from "./access";
import { logAudit } from "./audit";
import { benefitFor } from "./billing-math";
import { NotFoundError, PermissionError, RuleError } from "./errors";
import { activeOnly, findRecord, insertRecord, listRecords, updateRecord } from "./records";
import { requireUser } from "./session";

// ─── Payers, plans and cover ────────────────────────────────────────────

export function getPayers(): Payer[] {
  assertCan("insurance", "view");
  const payerId = payerRestriction(requireUser());
  return activeOnly(listRecords("payers")).filter((p) => !payerId || p.id === payerId);
}

export function getPlans(payerId?: ID): InsurancePlan[] {
  assertCan("insurance", "view");
  return activeOnly(listRecords("insurancePlans")).filter((p) => !payerId || p.payerId === payerId);
}

/** Throws if an HMO rep tries to touch another payer's record. */
function assertOwnPayer(payerId: ID): void {
  const own = payerRestriction(requireUser());
  if (own && own !== payerId) throw new PermissionError("This record belongs to another payer.");
}

export function getCoverages(filter: { patientId?: ID; payerId?: ID } = {}): Coverage[] {
  assertCan("insurance", "view");
  const own = payerRestriction(requireUser());
  return activeOnly(listRecords("coverages"))
    .filter((c) => !filter.patientId || c.patientId === filter.patientId)
    .filter((c) => !filter.payerId || c.payerId === filter.payerId)
    .filter((c) => !own || c.payerId === own);
}

/** Enrol a patient with an HMO or NHIA plan. */
export function addCoverage(input: Pick<Coverage, "patientId" | "payerId" | "planId" | "enrolleeId" | "relationship" | "employer" | "periodStart" | "periodEnd">): Coverage {
  const user = assertCan("patients", "update");
  const plan = findRecord("insurancePlans", input.planId);
  if (!plan || plan.payerId !== input.payerId) throw new RuleError("Choose a plan from the selected payer.");
  if (!input.enrolleeId.trim()) throw new RuleError("Enter the enrollee ID from the HMO card.");
  if (activeOnly(listRecords("coverages")).some((c) => c.payerId === input.payerId && c.enrolleeId === input.enrolleeId)) throw new RuleError("That enrollee ID is already registered to a patient.");
  const coverage = insertRecord("coverages", { resourceType: "Coverage", facilityId: null, ...input, coverageStatus: "active", usedKobo: 0 }, user.id, "cov");
  logAudit({ action: "create", resourceType: "Coverage", resourceId: coverage.id, patientId: input.patientId, summary: `Added cover ${input.enrolleeId}` });
  return coverage;
}

export interface EligibilityResult {
  eligible: boolean;
  coverage?: Coverage;
  payer?: Payer;
  plan?: InsurancePlan;
  /** Why not eligible, or notes such as "pre-authorisation needed" */
  messages: string[];
  remainingKobo: Kobo;
  copayPercent?: number;
  requiresPreAuth?: boolean;
}

/** Is the patient covered today, and for this kind of service? */
export function checkEligibility(patientId: ID, category?: ChargeCategory): EligibilityResult {
  assertCan("insurance", "view");
  const coverage = getCoverages({ patientId }).sort((a, b) => b.periodEnd.localeCompare(a.periodEnd))[0];
  if (!coverage) return { eligible: false, messages: ["No HMO or NHIA cover on record. The patient pays out of pocket."], remainingKobo: 0 };
  const payer = findRecord("payers", coverage.payerId)!;
  const plan = findRecord("insurancePlans", coverage.planId)!;
  const messages: string[] = [];
  const today = lagosDate();
  if (coverage.coverageStatus !== "active") messages.push(`Cover is ${coverage.coverageStatus}.`);
  if (today < coverage.periodStart || today > coverage.periodEnd) messages.push(`Cover runs ${coverage.periodStart} to ${coverage.periodEnd}; today is outside it.`);
  const remainingKobo = Math.max(0, plan.annualLimitKobo - coverage.usedKobo);
  if (remainingKobo === 0) messages.push("Annual benefit limit has been used up.");

  const benefit = category ? benefitFor(plan, category) : undefined;
  if (category && !benefit) messages.push(`${plan.name} does not cover ${category} services.`);
  const eligible = messages.length === 0;
  if (eligible) {
    messages.push(`${formatNaira(remainingKobo)} left of ${formatNaira(plan.annualLimitKobo)} this year.`);
    if (benefit?.requiresPreAuth) messages.push("Pre-authorisation is required for this service.");
    if (benefit?.copayPercent) messages.push(`Patient pays ${benefit.copayPercent}% co-pay.`);
    if (daysUntil(coverage.periodEnd) <= 30) messages.push(`Cover ends on ${coverage.periodEnd}.`);
  }
  logAudit({ action: "read", resourceType: "Coverage", resourceId: coverage.id, patientId, summary: `Eligibility check: ${eligible ? "eligible" : "not eligible"}` });
  return { eligible, coverage, payer, plan, messages, remainingKobo, copayPercent: benefit?.copayPercent, requiresPreAuth: benefit?.requiresPreAuth };
}

// ─── Pre-authorisation ──────────────────────────────────────────────────

export function getPreAuthorisations(filter: { scope?: FacilityScope; status?: PreAuthStatus; patientId?: ID } = {}): PreAuthorisation[] {
  assertCan("preauth", "view");
  const own = payerRestriction(requireUser());
  // HMO reps work across facilities, so their filter is the payer, not the facility
  const ids = own ? null : resolveScope(filter.scope);
  return activeOnly(listRecords("preAuthorisations"))
    .filter((p) => (own ? p.payerId === own : inFacilities(p.facilityId, ids!)))
    .filter((p) => !filter.status || p.preAuthStatus === filter.status)
    .filter((p) => !filter.patientId || p.patientId === filter.patientId)
    .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
}

export function requestPreAuthorisation(input: { patientId: ID; encounterId?: ID; services: { code: Coding; amountKobo: Kobo }[]; diagnosis: Coding[] }, facilityId?: ID): PreAuthorisation {
  const user = assertCan("preauth", "create");
  const facility = requireFacility(facilityId);
  const coverage = activeOnly(listRecords("coverages")).find((c) => c.patientId === input.patientId && c.coverageStatus === "active");
  if (!coverage) throw new RuleError("The patient has no active cover.");
  if (input.services.length === 0) throw new RuleError("Add at least one service.");
  if (input.diagnosis.length === 0) throw new RuleError("Add the diagnosis the HMO should see.");
  const preAuth = insertRecord(
    "preAuthorisations",
    {
      facilityId: facility,
      patientId: input.patientId,
      coverageId: coverage.id,
      payerId: coverage.payerId,
      encounterId: input.encounterId,
      services: input.services,
      totalKobo: sumKobo(input.services.map((s) => s.amountKobo)),
      diagnosis: input.diagnosis,
      preAuthStatus: "requested",
      requestedBy: user.id,
      requestedAt: nowIso(),
    },
    user.id,
    "pa",
  );
  logAudit({ action: "create", resourceType: "Claim", resourceId: preAuth.id, patientId: input.patientId, facilityId: facility, summary: `Requested pre-authorisation for ${input.services.map((s) => s.code.display).join(", ")}` });
  return preAuth;
}

/** The HMO decides. Approval issues an authorisation code to quote on the claim. */
export function decidePreAuthorisation(id: ID, decision: "approved" | "queried" | "denied", note?: string): PreAuthorisation {
  const user = assertCan("preauth", "approve");
  const preAuth = findRecord("preAuthorisations", id);
  if (!preAuth) throw new NotFoundError("Pre-authorisation", id);
  assertOwnPayer(preAuth.payerId);
  if (preAuth.preAuthStatus !== "requested" && preAuth.preAuthStatus !== "queried") throw new RuleError("This request has already been decided.");
  if (decision !== "approved" && !note?.trim()) throw new RuleError("Give a note so the hospital knows what to do next.");
  const updated = updateRecord(
    "preAuthorisations",
    id,
    { preAuthStatus: decision, authCode: decision === "approved" ? `PA-${Math.floor(100_000 + Math.random() * 900_000)}` : undefined, respondedBy: user.id, respondedAt: nowIso(), responseNote: note },
    user.id,
  );
  logAudit({ action: "status-change", resourceType: "Claim", resourceId: id, patientId: preAuth.patientId, facilityId: preAuth.facilityId, summary: `Pre-authorisation ${decision}` });
  return updated;
}

/** The hospital answers a query and sends the request back. */
export function answerPreAuthQuery(id: ID, reply: string): PreAuthorisation {
  const user = assertCan("preauth", "create");
  const preAuth = findRecord("preAuthorisations", id);
  if (!preAuth || preAuth.preAuthStatus !== "queried") throw new RuleError("Only queried requests can be answered.");
  return updateRecord("preAuthorisations", id, { preAuthStatus: "requested", responseNote: `${preAuth.responseNote ?? ""}\nHospital reply: ${reply}` }, user.id);
}

// ─── Claims ─────────────────────────────────────────────────────────────

export function getClaims(filter: { scope?: FacilityScope; status?: ClaimStatus; payerId?: ID; patientId?: ID } = {}): Claim[] {
  const user = assertCan("claims", "view");
  const own = payerRestriction(user);
  const ids = own ? null : resolveScope(filter.scope);
  return activeOnly(listRecords("claims"))
    .filter((c) => (own ? c.payerId === own : inFacilities(c.facilityId, ids!)))
    .filter((c) => !filter.status || c.claimStatus === filter.status)
    .filter((c) => !filter.payerId || c.payerId === filter.payerId)
    .filter((c) => !filter.patientId || c.patientId === filter.patientId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getClaim(id: ID): { claim: Claim; responses: ClaimResponse[] } {
  assertCan("claims", "view");
  const claim = findRecord("claims", id);
  if (!claim) throw new NotFoundError("Claim", id);
  assertOwnPayer(claim.payerId);
  logAudit({ action: "read", resourceType: "Claim", resourceId: id, patientId: claim.patientId, facilityId: claim.facilityId, summary: `Viewed claim ${claim.claimNumber}` });
  return { claim, responses: activeOnly(listRecords("claimResponses")).filter((r) => r.claimId === id).sort((a, b) => a.reviewedAt.localeCompare(b.reviewedAt)) };
}

/**
 * Build a draft claim from the insurance lines of an invoice. Diagnoses come
 * from the encounter, and the pre-authorisation code is added if there is one.
 */
export function createClaimFromInvoice(invoiceId: ID): Claim {
  const user = assertCan("claims", "create");
  const invoice = findRecord("invoices", invoiceId);
  if (!invoice) throw new NotFoundError("Invoice", invoiceId);
  if (!invoice.coverageId) throw new RuleError("This invoice is not linked to any cover.");
  if (activeOnly(listRecords("claims")).some((c) => c.invoiceId === invoiceId && c.claimStatus !== "rejected")) throw new RuleError("A claim already exists for this invoice.");
  const coverage = findRecord("coverages", invoice.coverageId)!;
  const payer = findRecord("payers", coverage.payerId)!;
  const lines = invoice.lines.filter((l) => l.payer === "insurance");
  if (lines.length === 0) throw new RuleError("Nothing on this invoice is billed to the HMO.");

  const diagnosis = activeOnly(listRecords("conditions")).filter((c) => c.encounterId && c.encounterId === invoice.encounterId).map((c) => c.code);
  const preAuth = activeOnly(listRecords("preAuthorisations")).find((p) => p.patientId === invoice.patientId && p.preAuthStatus === "approved" && (!p.encounterId || p.encounterId === invoice.encounterId));
  const count = listRecords("claims").filter((c) => c.payerId === payer.id).length;
  const at = nowIso();
  const claim = insertRecord(
    "claims",
    {
      resourceType: "Claim",
      facilityId: invoice.facilityId,
      claimNumber: `CLM-${payer.code}-${pad(count + 900, 5)}`,
      patientId: invoice.patientId,
      coverageId: coverage.id,
      payerId: payer.id,
      encounterId: invoice.encounterId,
      invoiceId,
      preAuthCode: preAuth?.authCode,
      diagnosis,
      items: lines.map((l, i) => ({ sequence: i + 1, code: { system: "LOCAL", code: l.code, display: l.description }, quantity: l.quantity, unitPriceKobo: l.unitPriceKobo, netKobo: l.totalKobo })),
      totalKobo: invoice.insuranceShareKobo,
      claimStatus: "draft",
      history: [{ status: "draft", at, by: user.id }],
    },
    user.id,
    "clm",
  );
  logAudit({ action: "create", resourceType: "Claim", resourceId: claim.id, patientId: claim.patientId, facilityId: claim.facilityId, summary: `Drafted claim ${claim.claimNumber} for ${formatNaira(claim.totalKobo)}` });
  return claim;
}

function moveClaim(claim: Claim, status: ClaimStatus, by: ID, note?: string, extra: Partial<Claim> = {}): Claim {
  const updated = updateRecord("claims", claim.id, { claimStatus: status, history: [...claim.history, { status, at: nowIso(), by, note }], ...extra }, by);
  logAudit({ action: "status-change", resourceType: "Claim", resourceId: claim.id, patientId: claim.patientId, facilityId: claim.facilityId, summary: `Claim ${claim.claimNumber} → ${status}${note ? `: ${note}` : ""}` });
  return updated;
}

/** Send a draft (or a queried claim after answering) to the HMO. */
export function submitClaim(id: ID, note?: string): Claim {
  const user = assertCan("claims", "update");
  const claim = findRecord("claims", id);
  if (!claim) throw new NotFoundError("Claim", id);
  if (claim.claimStatus !== "draft" && claim.claimStatus !== "queried") throw new RuleError("Only draft or queried claims can be submitted.");
  if (claim.diagnosis.length === 0) throw new RuleError("Add at least one ICD-10 diagnosis before submitting.");
  return moveClaim(claim, "submitted", user.id, note, { submittedAt: nowIso() });
}

/**
 * HMO review. "partly-approved" approves a smaller amount. Approval adds the
 * approved amount to the enrollee's used benefit.
 */
export function reviewClaim(id: ID, outcome: ClaimResponse["outcome"], note?: string, approvedKobo?: Kobo): ClaimResponse {
  const user = assertCan("claim-review", "approve");
  const claim = findRecord("claims", id);
  if (!claim) throw new NotFoundError("Claim", id);
  assertOwnPayer(claim.payerId);
  if (claim.claimStatus !== "submitted") throw new RuleError("Only submitted claims can be reviewed.");
  if (outcome !== "approved" && !note?.trim()) throw new RuleError("Explain the decision so the hospital can respond.");
  const amount = outcome === "approved" ? claim.totalKobo : outcome === "partly-approved" ? (approvedKobo ?? 0) : 0;
  if (outcome === "partly-approved" && (amount <= 0 || amount >= claim.totalKobo)) throw new RuleError("A partial approval must be more than zero and less than the claimed amount.");

  const response = insertRecord(
    "claimResponses",
    { resourceType: "ClaimResponse", facilityId: claim.facilityId, claimId: id, payerId: claim.payerId, outcome, approvedKobo: amount, note, reviewerId: user.id, reviewedAt: nowIso() },
    user.id,
    "cr",
  );
  const status: ClaimStatus = outcome === "queried" ? "queried" : outcome === "rejected" ? "rejected" : "approved";
  moveClaim(claim, status, user.id, note);
  if (amount > 0) {
    const coverage = findRecord("coverages", claim.coverageId)!;
    updateRecord("coverages", coverage.id, { usedKobo: coverage.usedKobo + amount }, user.id);
  }
  return response;
}

/** Record that the HMO has paid an approved claim (e.g. from the bank statement). */
export function markClaimPaid(id: ID, paymentRef: string): Claim {
  const user = assertCan("claims", "update");
  const claim = findRecord("claims", id);
  if (!claim) throw new NotFoundError("Claim", id);
  if (claim.claimStatus !== "approved") throw new RuleError("Only approved claims can be marked paid.");
  if (!paymentRef.trim()) throw new RuleError("Enter the payment reference.");
  const response = activeOnly(listRecords("claimResponses")).filter((r) => r.claimId === id && r.approvedKobo > 0).at(-1);
  if (response) updateRecord("claimResponses", response.id, { paymentRef, paidAt: nowIso() }, user.id);
  return moveClaim(claim, "paid", user.id, `Payment ref ${paymentRef}`);
}

// ─── Reconciliation ─────────────────────────────────────────────────────

export interface PayerReconciliation {
  payer: Payer;
  claimCount: number;
  byStatus: Record<ClaimStatus, number>;
  claimedKobo: Kobo;
  approvedKobo: Kobo;
  paidKobo: Kobo;
  /** Approved but not yet paid */
  awaitingPaymentKobo: Kobo;
  /** Claimed minus approved on decided claims (rejections and cuts) */
  disallowedKobo: Kobo;
  /** Approved claims older than the payer's payment terms */
  overdueCount: number;
}

/** Per-payer totals: what we claimed, what was approved, what has been paid. */
export function getReconciliation(scope?: FacilityScope): PayerReconciliation[] {
  const claims = getClaims({ scope });
  const responses = activeOnly(listRecords("claimResponses"));
  const approvedFor = (claimId: ID) => sumKobo(responses.filter((r) => r.claimId === claimId).map((r) => r.approvedKobo));
  const payers = [...new Set(claims.map((c) => c.payerId))].map((id) => findRecord("payers", id)!);

  return payers.map((payer) => {
    const mine = claims.filter((c) => c.payerId === payer.id);
    const byStatus = { draft: 0, submitted: 0, queried: 0, approved: 0, rejected: 0, paid: 0 } as Record<ClaimStatus, number>;
    for (const c of mine) byStatus[c.claimStatus] += 1;
    const decided = mine.filter((c) => ["approved", "rejected", "paid"].includes(c.claimStatus));
    const approved = mine.filter((c) => c.claimStatus === "approved");
    const lastApproval = (c: Claim) => c.history.filter((h) => h.status === "approved").at(-1)?.at ?? c.updatedAt;
    return {
      payer,
      claimCount: mine.length,
      byStatus,
      claimedKobo: sumKobo(mine.map((c) => c.totalKobo)),
      approvedKobo: sumKobo(decided.map((c) => approvedFor(c.id))),
      paidKobo: sumKobo(mine.filter((c) => c.claimStatus === "paid").map((c) => approvedFor(c.id))),
      awaitingPaymentKobo: sumKobo(approved.map((c) => approvedFor(c.id))),
      disallowedKobo: sumKobo(decided.map((c) => c.totalKobo - approvedFor(c.id))),
      overdueCount: approved.filter((c) => -daysUntil(lastApproval(c)) > payer.paymentTermsDays).length,
    };
  });
}
