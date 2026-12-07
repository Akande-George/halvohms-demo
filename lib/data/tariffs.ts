/**
 * Tariff and scheme management, and drug formularies.
 *
 * A tariff is what an HMO or NHIA has agreed to pay: a percentage of the list
 * price by category, fixed prices for some items, and its drug list. The
 * facility formulary is the drugs a facility prices and keeps in stock.
 */
import { z } from "zod";
import type { ChargeCategory, FacilityScope, ID, Kobo, PayerTariff } from "@/lib/types";
import { allDrugs, findDrug } from "./catalogue";
import { can } from "@/lib/permissions";
import { nairaToKobo } from "@/lib/utils/money";
import { lagosDate } from "@/lib/utils/time";
import { assertCan, assertFacilityAccess, assertPatientAccess, resolveScope } from "./access";
import { logAudit } from "./audit";
import { activeTariff, priceFor } from "./billing";
import { onFormulary, tariffPrice } from "./billing-math";
import { NotFoundError, PermissionError, RuleError } from "./errors";
import { availableQuantity } from "./inventory";
import { activeOnly, findRecord, insertRecord, listRecords, updateRecord } from "./records";
import { requireUser } from "./session";

export const TARIFF_CATEGORIES: ChargeCategory[] = ["consultation", "laboratory", "imaging", "drug", "procedure", "bed", "consumable"];

export interface TariffRow {
  payerId: ID;
  payerName: string;
  payerCode: string;
  payerType: string;
  tariff?: PayerTariff;
  /** How many drugs the scheme pays for */
  drugsCovered: number;
}

export interface TariffDesk {
  canEdit: boolean;
  rows: TariffRow[];
}

/** Every payer and its tariff, for the billing office. */
export function getTariffDesk(): TariffDesk {
  const user = assertCan("price-list", "view");
  const rows = activeOnly(listRecords("payers")).map((payer) => {
    const tariff = activeTariff(payer.id);
    return {
      payerId: payer.id,
      payerName: payer.name,
      payerCode: payer.code,
      payerType: payer.payerType,
      tariff,
      drugsCovered: !tariff || tariff.formulary === "all" ? allDrugs().length : tariff.formulary.length,
    };
  });
  return { canEdit: can(user.role, "price-list", "update"), rows };
}

/** List price beside the HMO's price for a few common items at one facility, so the effect of a tariff is easy to see. */
export function compareTariffPrices(payerId: ID, facilityId: ID, codes: string[]): { code: string; name: string; listKobo: Kobo; tariffKobo: Kobo }[] {
  assertCan("price-list", "view");
  const tariff = activeTariff(payerId);
  return codes.flatMap((code) => {
    const item = priceFor(facilityId, code);
    if (!item) return [];
    return [{ code, name: item.name, listKobo: item.priceKobo, tariffKobo: tariff ? tariffPrice(tariff, item.category, code, item.priceKobo) : item.priceKobo }];
  });
}

const tariffSchema = z.object({
  name: z.string().trim().min(3, "Give the tariff a name").max(80),
  categoryPercent: z.record(z.string(), z.coerce.number().int("Use whole numbers").min(10, "At least 10%").max(150, "At most 150%")),
  overrides: z.array(z.object({ code: z.string().min(1), name: z.string().min(1), naira: z.coerce.number().min(0, "A price cannot be negative") })),
});
export type TariffInput = z.input<typeof tariffSchema>;

/** Save a payer's agreed prices (creates the tariff if the payer has none). */
export function saveTariff(payerId: ID, input: TariffInput): PayerTariff {
  const user = assertCan("price-list", "update");
  const payer = findRecord("payers", payerId);
  if (!payer) throw new NotFoundError("Payer", payerId);
  const data = tariffSchema.parse(input);
  const categoryPercent = Object.fromEntries(Object.entries(data.categoryPercent).filter(([k]) => TARIFF_CATEGORIES.includes(k as ChargeCategory))) as PayerTariff["categoryPercent"];
  const overrides = data.overrides.map((o) => ({ code: o.code, name: o.name, priceKobo: nairaToKobo(o.naira) }));
  if (new Set(overrides.map((o) => o.code)).size !== overrides.length) throw new RuleError("Each item can only have one fixed price.");
  const existing = activeTariff(payerId);
  const saved = existing
    ? updateRecord("tariffs", existing.id, { name: data.name, categoryPercent, overrides }, user.id)
    : insertRecord("tariffs", { resourceType: "PayerTariff", facilityId: null, payerId, name: data.name, effectiveFrom: lagosDate(), categoryPercent, overrides, formulary: "all" }, user.id, "tariff");
  logAudit({ action: existing ? "update" : "create", resourceType: "PayerTariff", resourceId: saved.id, facilityId: null, summary: `Saved the ${payer.code} tariff (${Object.keys(categoryPercent).length} categories, ${overrides.length} fixed prices)` });
  return saved;
}

/** Add or remove a drug from a payer's drug list. */
export function setFormularyCover(payerId: ID, drugId: ID, covered: boolean): PayerTariff {
  const user = assertCan("price-list", "update");
  const tariff = activeTariff(payerId);
  if (!tariff) throw new RuleError("Set up a tariff for this payer first.");
  if (!findDrug(drugId)) throw new NotFoundError("Drug", drugId);
  const list = tariff.formulary === "all" ? allDrugs().map((d) => d.id) : tariff.formulary;
  const next = covered ? [...new Set([...list, drugId])] : list.filter((id) => id !== drugId);
  const saved = updateRecord("tariffs", tariff.id, { formulary: next.length === allDrugs().length ? "all" : next }, user.id);
  logAudit({ action: "update", resourceType: "PayerTariff", resourceId: tariff.id, facilityId: null, summary: `${covered ? "Added" : "Removed"} ${findDrug(drugId)!.genericName} ${covered ? "to" : "from"} the ${findRecord("payers", payerId)?.code} drug list` });
  return saved;
}

// ─── Formulary ──────────────────────────────────────────────────────────

/** Drugs this facility keeps: priced here and stocked here at some point. */
function facilityFormulary(facilityId: ID): Set<ID> {
  const stocked = new Set(listRecords("stockBatches").filter((b) => b.facilityId === facilityId && b.itemType === "drug").map((b) => b.itemId));
  return new Set(allDrugs().filter((d) => stocked.has(d.id) && priceFor(facilityId, d.id)).map((d) => d.id));
}

export interface FormularyRow {
  drugId: ID;
  genericName: string;
  strength: string;
  form: string;
  atcCode: string;
  brandNames: string[];
  /** On this facility's price list (the facility formulary) */
  onFacilityFormulary: boolean;
  listPriceKobo?: Kobo;
  inStock: number;
  /** Payers with a drug list, and whether they pay for this drug */
  schemes: { payerId: ID; code: string; covered: boolean }[];
}

/** The facility formulary with each scheme's cover, for pharmacy and prescribers. */
export function getFormulary(scope: FacilityScope, search = ""): { facilityId: ID; rows: FormularyRow[]; canEdit: boolean } {
  const user = requireUser();
  if (!can(user.role, "prescriptions") && !can(user.role, "dispensing") && !can(user.role, "price-list")) throw new PermissionError("Your role cannot view the formulary.");
  const facilityId = resolveScope(scope)[0];
  if (!facilityId) throw new RuleError("Choose a facility first.");
  const tariffs = activeOnly(listRecords("payers"))
    .map((p) => ({ payer: p, tariff: activeTariff(p.id) }))
    .filter((t) => t.tariff && t.tariff.formulary !== "all");
  const kept = facilityFormulary(facilityId);
  const q = search.trim().toLowerCase();
  const rows = allDrugs().filter((d) => !q || d.genericName.toLowerCase().includes(q) || d.atcCode.toLowerCase().startsWith(q) || d.brandNames.some((b) => b.toLowerCase().includes(q))).map((d) => {
    const price = priceFor(facilityId, d.id);
    return {
      drugId: d.id,
      genericName: d.genericName,
      strength: d.strength,
      form: d.form,
      atcCode: d.atcCode,
      brandNames: d.brandNames,
      onFacilityFormulary: kept.has(d.id),
      listPriceKobo: price?.priceKobo,
      inStock: availableQuantity(facilityId, d.id),
      schemes: tariffs.map(({ payer, tariff }) => ({ payerId: payer.id, code: payer.code, covered: onFormulary(tariff, d.id) })),
    };
  });
  return { facilityId, rows, canEdit: can(user.role, "price-list", "update") };
}

export interface FormularyStatus {
  onFacilityFormulary: boolean;
  inStock: number;
  /** Set when the patient has cover */
  payerCode?: string;
  coveredByScheme?: boolean;
}

/** What the prescriber should know about a drug for this patient: stocked here, and paid for by their scheme? */
export function getFormularyStatus(patientId: ID, drugId: ID, facilityId: ID): FormularyStatus {
  // Shows the patient's insurance, so the user must be allowed to open this patient
  const patient = findRecord("patients", patientId);
  if (!patient) throw new NotFoundError("Patient", patientId);
  const user = assertPatientAccess(patient);
  assertFacilityAccess(user, facilityId, "That facility");
  const coverage = activeOnly(listRecords("coverages")).find((c) => c.patientId === patientId && c.coverageStatus === "active");
  const tariff = coverage ? activeTariff(coverage.payerId) : undefined;
  return {
    onFacilityFormulary: facilityFormulary(facilityId).has(drugId),
    inStock: availableQuantity(facilityId, drugId),
    payerCode: coverage ? findRecord("payers", coverage.payerId)?.code : undefined,
    coveredByScheme: coverage ? onFormulary(tariff, drugId) : undefined,
  };
}
