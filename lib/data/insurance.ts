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
  CodeSystem,
  Coverage,
  FacilityScope,
  ID,
  InsurancePlan,
  Invoice,
  Kobo,
  Payer,
  PriceListItem,
  PreAuthorisation,
  PreAuthStatus,
} from "@/lib/types";
import { pad } from "@/lib/utils/ids";
import { isRichText, richTextLength } from "@/lib/utils/rich-text";
import { icd10 } from "./diagnosis-codes";
import { formatNaira, nairaToKobo, sumKobo } from "@/lib/utils/money";
import { daysUntil, formatDate, lagosDate, nowIso } from "@/lib/utils/time";
import { assertCan, assertFacilityAccess, inFacilities, payerRestriction, requireFacility, resolveScope } from "./access";
import { logAudit } from "./audit";
import { benefitFor } from "./billing-math";
import { claimItemsFor } from "./claim-items";
import { NotFoundError, PermissionError, RuleError } from "./errors";
import { activeOnly, findRecord, insertRecord, listRecords, updateRecord } from "./records";
import { claimPaidSchema, claimReviewSchema, preAuthDecisionSchema, preAuthRequestSchema, replySchema, type ClaimReviewInput, type PreAuthRequestInput } from "./schemas";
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
  if (today < coverage.periodStart || today > coverage.periodEnd) messages.push(`Cover runs ${formatDate(coverage.periodStart)} to ${formatDate(coverage.periodEnd)}; today is outside it.`);
  const remainingKobo = Math.max(0, plan.annualLimitKobo - coverage.usedKobo);
  if (remainingKobo === 0) messages.push("Annual benefit limit has been used up.");

  const benefit = category ? benefitFor(plan, category) : undefined;
  if (category && !benefit) messages.push(`${plan.name} does not cover ${category} services.`);
  const eligible = messages.length === 0;
  if (eligible) {
    messages.push(`${formatNaira(remainingKobo)} left of ${formatNaira(plan.annualLimitKobo)} this year.`);
    if (benefit?.requiresPreAuth) messages.push("Pre-authorisation is required for this service.");
    if (benefit?.copayPercent) messages.push(`Patient pays ${benefit.copayPercent}% co-pay.`);
    if (daysUntil(coverage.periodEnd) <= 30) messages.push(`Cover ends on ${formatDate(coverage.periodEnd)}.`);
  }
  logAudit({ action: "read", resourceType: "Coverage", resourceId: coverage.id, patientId, summary: `Eligibility check: ${eligible ? "eligible" : "not eligible"}` });
  return { eligible, coverage, payer, plan, messages, remainingKobo, copayPercent: benefit?.copayPercent, requiresPreAuth: benefit?.requiresPreAuth };
}

// ─── Pre-authorisation ──────────────────────────────────────────────────

/** Hospital staff may only touch records at their facilities; HMO reps only their own payer's. */
function assertCanSee(record: { facilityId: ID; payerId: ID }, what: string): void {
  const user = requireUser();
  if (payerRestriction(user)) assertOwnPayer(record.payerId);
  else assertFacilityAccess(user, record.facilityId, what);
}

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

/** Services that can go on a pre-authorisation (scans, procedures, tests, admission days), with prices. */
export function searchPreAuthServices(facilityId: ID, query: string, limit = 8): PriceListItem[] {
  const user = assertCan("preauth", "create");
  assertFacilityAccess(user, facilityId, "That price list");
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  return activeOnly(listRecords("priceList"))
    .filter((p) => p.facilityId === facilityId && p.category !== "registration" && p.category !== "other")
    .filter((p) => p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q))
    .slice(0, limit);
}

/**
 * Ask the HMO to approve services before they are given (scans, surgery,
 * admission). Services come from the facility price list; diagnoses are ICD-10.
 */
export function requestPreAuthorisation(input: PreAuthRequestInput, facilityId?: ID): PreAuthorisation {
  const user = assertCan("preauth", "create");
  const data = preAuthRequestSchema.parse(input);
  const facility = requireFacility(facilityId);
  const eligibility = checkEligibility(data.patientId);
  if (!eligibility.eligible || !eligibility.coverage) throw new RuleError(eligibility.messages[0] ?? "The patient has no active cover.");
  const coverage = eligibility.coverage;
  const services = data.priceItemIds.map((id) => {
    const item = findRecord("priceList", id);
    if (!item || item.facilityId !== facility || item.recordStatus !== "active") throw new RuleError("Choose services from this facility's price list.");
    const system: CodeSystem = item.category === "laboratory" ? "LOINC" : item.category === "imaging" || item.category === "procedure" ? "CPT" : "LOCAL";
    return { code: { system, code: item.code, display: item.name }, amountKobo: item.priceKobo };
  });
  const diagnosis = data.diagnosisCodes.map((code) => icd10(code));
  // Link it to the patient's open visit here, if there is one
  const encounter = activeOnly(listRecords("encounters")).find((e) => e.patientId === data.patientId && e.facilityId === facility && e.encounterStatus !== "finished" && e.encounterStatus !== "cancelled");
  const preAuth = insertRecord(
    "preAuthorisations",
    {
      facilityId: facility,
      patientId: data.patientId,
      coverageId: coverage.id,
      payerId: coverage.payerId,
      encounterId: encounter?.id,
      services,
      totalKobo: sumKobo(services.map((s) => s.amountKobo)),
      diagnosis,
      preAuthStatus: "requested",
      requestedBy: user.id,
      requestedAt: nowIso(),
      responseNote: data.note ? `Hospital note: ${data.note}` : undefined,
    },
    user.id,
    "pa",
  );
  logAudit({ action: "create", resourceType: "Claim", resourceId: preAuth.id, patientId: data.patientId, facilityId: facility, summary: `Requested pre-authorisation for ${services.map((s) => s.code.display).join(", ")}` });
  return preAuth;
}

/** The HMO decides. Approval issues an authorisation code to quote on the claim. */
export function decidePreAuthorisation(id: ID, input: { decision: "approved" | "queried" | "denied"; note?: string }): PreAuthorisation {
  const user = assertCan("preauth", "approve");
  const { decision, note } = preAuthDecisionSchema.parse(input);
  const preAuth = findRecord("preAuthorisations", id);
  if (!preAuth) throw new NotFoundError("Pre-authorisation", id);
  assertOwnPayer(preAuth.payerId);
  if (preAuth.preAuthStatus !== "requested") throw new RuleError(preAuth.preAuthStatus === "queried" ? "Waiting for the hospital to answer your question." : "This request has already been decided.");
  const thread = [preAuth.responseNote, note && `HMO: ${note}`].filter(Boolean).join("\n");
  const updated = updateRecord(
    "preAuthorisations",
    id,
    { preAuthStatus: decision, authCode: decision === "approved" ? `PA-${Math.floor(100_000 + Math.random() * 900_000)}` : undefined, respondedBy: user.id, respondedAt: nowIso(), responseNote: thread || undefined },
    user.id,
  );
  logAudit({ action: "status-change", resourceType: "Claim", resourceId: id, patientId: preAuth.patientId, facilityId: preAuth.facilityId, summary: `Pre-authorisation ${decision}${note ? `: ${note}` : ""}` });
  return updated;
}

/** The hospital answers a query and sends the request back to the HMO. */
export function answerPreAuthQuery(id: ID, input: { reply: string }): PreAuthorisation {
  const user = assertCan("preauth", "create");
  const { reply } = replySchema.parse(input);
  const preAuth = findRecord("preAuthorisations", id);
  if (!preAuth) throw new NotFoundError("Pre-authorisation", id);
  assertCanSee(preAuth, "This request");
  if (preAuth.preAuthStatus !== "queried") throw new RuleError("Only queried requests can be answered.");
  const updated = updateRecord("preAuthorisations", id, { preAuthStatus: "requested", responseNote: `${preAuth.responseNote ?? ""}\nHospital: ${reply}`.trim() }, user.id);
  logAudit({ action: "update", resourceType: "Claim", resourceId: id, patientId: preAuth.patientId, facilityId: preAuth.facilityId, summary: "Answered pre-authorisation query" });
  return updated;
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

/** Load a claim the user may see (their facility, or their own payer for HMO reps). */
function loadClaim(id: ID): Claim {
  const claim = findRecord("claims", id);
  if (!claim || claim.recordStatus !== "active") throw new NotFoundError("Claim", id);
  assertCanSee(claim, "This claim");
  return claim;
}

export function getClaim(id: ID): { claim: Claim; responses: ClaimResponse[] } {
  assertCan("claims", "view");
  const claim = loadClaim(id);
  logAudit({ action: "read", resourceType: "Claim", resourceId: id, patientId: claim.patientId, facilityId: claim.facilityId, summary: `Viewed claim ${claim.claimNumber}` });
  return { claim, responses: activeOnly(listRecords("claimResponses")).filter((r) => r.claimId === id).sort((a, b) => a.reviewedAt.localeCompare(b.reviewedAt)) };
}

/** Why a bill cannot be claimed yet (or undefined if it can). */
export function claimBlocker(invoice: Invoice): string | undefined {
  if (invoice.invoiceStatus === "void") return "This bill was voided.";
  if (!invoice.coverageId || invoice.insuranceShareKobo <= 0) return "Nothing on this bill is billed to an HMO.";
  const encounter = invoice.encounterId ? findRecord("encounters", invoice.encounterId) : undefined;
  if (encounter && encounter.encounterStatus !== "finished" && encounter.encounterStatus !== "cancelled") return "Finish the visit or discharge the patient first, so the claim has every charge.";
  if (activeOnly(listRecords("claims")).some((c) => c.invoiceId === invoice.id && c.claimStatus !== "rejected")) return "A claim already exists for this bill.";
  return undefined;
}

/**
 * Build a draft claim from the HMO share of a bill. Diagnoses come from the
 * visit, and an approved pre-authorisation code is added if there is one.
 */
export function createClaimFromInvoice(invoiceId: ID): Claim {
  const user = assertCan("claims", "create");
  const invoice = findRecord("invoices", invoiceId);
  if (!invoice) throw new NotFoundError("Invoice", invoiceId);
  assertFacilityAccess(user, invoice.facilityId, "This bill");
  const blocker = claimBlocker(invoice);
  if (blocker) throw new RuleError(blocker);
  const coverage = findRecord("coverages", invoice.coverageId!)!;
  const payer = findRecord("payers", coverage.payerId)!;
  const items = claimItemsFor(invoice, findRecord("insurancePlans", coverage.planId));
  if (items.length === 0) throw new RuleError("Nothing on this bill is billed to an HMO.");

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
      items,
      totalKobo: sumKobo(items.map((i) => i.netKobo)),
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

/** Fix the ICD-10 diagnoses on a draft or queried claim (a common reason HMOs query). */
export function setClaimDiagnosis(id: ID, codes: string[]): Claim {
  const user = assertCan("claims", "update");
  const claim = loadClaim(id);
  if (claim.claimStatus !== "draft" && claim.claimStatus !== "queried") throw new RuleError("Diagnoses can only be changed before the HMO decides.");
  if (codes.length === 0) throw new RuleError("Keep at least one ICD-10 diagnosis.");
  const diagnosis = [...new Set(codes)].map((code) => icd10(code));
  const updated = updateRecord("claims", id, { diagnosis }, user.id);
  logAudit({ action: "update", resourceType: "Claim", resourceId: id, patientId: claim.patientId, facilityId: claim.facilityId, summary: `Claim ${claim.claimNumber} diagnoses: ${diagnosis.map((d) => d.code).join(", ")}` });
  return updated;
}

/** Send a draft to the HMO, or send a queried claim back with an answer. */
export function submitClaim(id: ID, note?: string): Claim {
  const user = assertCan("claims", "update");
  const claim = loadClaim(id);
  if (claim.claimStatus !== "draft" && claim.claimStatus !== "queried") throw new RuleError("Only draft or queried claims can be submitted.");
  if (claim.diagnosis.length === 0) throw new RuleError("Add at least one ICD-10 diagnosis before submitting.");
  const answer = note?.trim();
  if (claim.claimStatus === "queried" && (!answer || richTextLength(answer) < 5)) throw new RuleError("Answer the HMO's query before sending the claim back.");
  return moveClaim(claim, "submitted", user.id, answer || undefined, { submittedAt: nowIso() });
}

/**
 * HMO review. "partly-approved" approves a smaller amount. Approval adds the
 * approved amount to the enrollee's used benefit.
 */
export function reviewClaim(id: ID, input: ClaimReviewInput): ClaimResponse {
  const user = assertCan("claim-review", "approve");
  const { outcome, note, approvedNaira } = claimReviewSchema.parse(input);
  const claim = findRecord("claims", id);
  if (!claim) throw new NotFoundError("Claim", id);
  assertOwnPayer(claim.payerId);
  if (claim.claimStatus !== "submitted") throw new RuleError("Only submitted claims can be reviewed.");
  const amount = outcome === "approved" ? claim.totalKobo : outcome === "partly-approved" ? nairaToKobo(approvedNaira ?? 0) : 0;
  if (outcome === "partly-approved" && amount >= claim.totalKobo) throw new RuleError(`A part approval must be less than the ${formatNaira(claim.totalKobo)} claimed.`);

  const response = insertRecord(
    "claimResponses",
    { resourceType: "ClaimResponse", facilityId: claim.facilityId, claimId: id, payerId: claim.payerId, outcome, approvedKobo: amount, note: note || undefined, reviewerId: user.id, reviewedAt: nowIso() },
    user.id,
    "cr",
  );
  const status: ClaimStatus = outcome === "queried" ? "queried" : outcome === "rejected" ? "rejected" : "approved";
  const partly = `Approved ${formatNaira(amount)} of ${formatNaira(claim.totalKobo)}`;
  // A formatted (rich text) note gets the amount as its own first paragraph
  const partlyNote = !note ? partly : isRichText(note) ? `<p>${partly}.</p>${note}` : `${partly}. ${note}`;
  moveClaim(claim, status, user.id, outcome === "partly-approved" ? partlyNote : note || undefined);
  if (amount > 0) {
    const coverage = findRecord("coverages", claim.coverageId)!;
    updateRecord("coverages", coverage.id, { usedKobo: coverage.usedKobo + amount }, user.id);
  }
  return response;
}

/** Record that the HMO has paid an approved claim (e.g. from the bank statement). */
export function markClaimPaid(id: ID, input: { reference: string }): Claim {
  const user = assertCan("claims", "update");
  const { reference } = claimPaidSchema.parse(input);
  const claim = loadClaim(id);
  if (claim.claimStatus !== "approved") throw new RuleError("Only approved claims can be marked paid.");
  const response = activeOnly(listRecords("claimResponses")).filter((r) => r.claimId === id && r.approvedKobo > 0).at(-1);
  if (response) updateRecord("claimResponses", response.id, { paymentRef: reference, paidAt: nowIso() }, user.id);
  return moveClaim(claim, "paid", user.id, `Payment ref ${reference}`);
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
