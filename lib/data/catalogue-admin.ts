/**
 * Adding, editing and archiving drugs and store items in the group catalogue.
 *
 * Nothing is deleted: an archived drug can no longer be prescribed, stocked
 * or ordered, but old prescriptions and stock records still show its name,
 * and it can be brought back.
 */
import { z } from "zod";
import type { CatalogueDrug, CatalogueItem, DoseForm, ID, Route } from "@/lib/types";
import { nairaToKobo } from "@/lib/utils/money";
import { assertCan } from "./access";
import { logAudit } from "./audit";
import { NotFoundError, RuleError } from "./errors";
import { availableQuantity } from "./inventory";
import { activeOnly, findRecord, insertRecord, listRecords, setRecordStatus, updateRecord } from "./records";

export const DOSE_FORMS: DoseForm[] = ["tablet", "capsule", "syrup", "suspension", "injection", "infusion", "inhaler", "cream", "suppository", "sachet", "drops"];
export const ROUTES: Route[] = ["oral", "IV", "IM", "SC", "topical", "inhaled", "rectal", "vaginal", "ophthalmic"];
export const ITEM_CATEGORIES: CatalogueItem["category"][] = ["consumable", "reagent", "linen", "equipment", "stationery"];

const text = (label: string, max: number) => z.string().trim().min(1, `${label} is required`).max(max, `${label} is too long`);
const naira = z.coerce.number({ message: "Enter an amount in naira" }).min(0, "Cannot be negative").max(10_000_000, "That amount is too high");
const reorder = z.coerce.number({ message: "Enter a number" }).int("Use a whole number").min(0, "Cannot be negative").max(100_000);

export const drugSchema = z.object({
  genericName: text("Generic name", 80),
  /** Comma separated, e.g. "Coartem, Lonart" */
  brandNames: z.string().trim().max(120).default(""),
  // WHO ATC: a letter, two digits, then letters and digits down to the chemical (e.g. P01BF01)
  atcCode: z.string().trim().toUpperCase().regex(/^[A-Z]\d{2}([A-Z]([A-Z](\d{2})?)?)?$/, "Use a WHO ATC code such as P01BF01"),
  strength: text("Strength", 40),
  form: z.enum(DOSE_FORMS as [DoseForm, ...DoseForm[]], { message: "Choose a form" }),
  route: z.enum(ROUTES as [Route, ...Route[]], { message: "Choose a route" }),
  unit: text("Stock unit", 30),
  defaultFrequency: text("Usual frequency", 40),
  naira,
  reorderLevel: reorder,
  controlled: z.boolean().default(false),
});
export type DrugInput = z.input<typeof drugSchema>;

export const itemSchema = z.object({
  name: text("Name", 80),
  category: z.enum(ITEM_CATEGORIES as [CatalogueItem["category"], ...CatalogueItem["category"][]], { message: "Choose a category" }),
  unit: text("Unit", 30),
  naira,
  reorderLevel: reorder,
});
export type ItemInput = z.input<typeof itemSchema>;

function drugFields(input: DrugInput) {
  const d = drugSchema.parse(input);
  return {
    genericName: d.genericName,
    brandNames: d.brandNames.split(",").map((b) => b.trim()).filter(Boolean),
    atcCode: d.atcCode,
    strength: d.strength,
    form: d.form,
    route: d.route,
    unit: d.unit,
    defaultFrequency: d.defaultFrequency,
    priceKobo: nairaToKobo(d.naira),
    reorderLevel: d.reorderLevel,
    controlled: d.controlled,
  };
}

/** Same generic name and strength already in the catalogue? */
function assertNewDrug(genericName: string, strength: string, exceptId?: ID) {
  const clash = listRecords("drugs").find((d) => d.id !== exceptId && d.genericName.toLowerCase() === genericName.toLowerCase() && d.strength.toLowerCase() === strength.toLowerCase());
  if (clash) throw new RuleError(`${clash.genericName} ${clash.strength} is already in the catalogue${clash.recordStatus === "active" ? "" : " (archived: restore it instead)"}.`);
}

/** All drugs, archived too, for the catalogue screen. */
export function getDrugCatalogue(search = "", showArchived = false): CatalogueDrug[] {
  assertCan("pharmacy-stock", "view");
  const q = search.trim().toLowerCase();
  return listRecords("drugs")
    .filter((d) => showArchived || d.recordStatus === "active")
    .filter((d) => !q || d.genericName.toLowerCase().includes(q) || d.atcCode.toLowerCase().startsWith(q) || d.brandNames.some((b) => b.toLowerCase().includes(q)))
    .sort((a, b) => a.genericName.localeCompare(b.genericName));
}

/** Add a drug and give it a price at every facility, so it can be stocked and billed straight away. */
export function createDrug(input: DrugInput): CatalogueDrug {
  const user = assertCan("pharmacy-stock", "update");
  const fields = drugFields(input);
  assertNewDrug(fields.genericName, fields.strength);
  const drug = insertRecord("drugs", { resourceType: "Medication", facilityId: null, ...fields }, user.id, "drug");
  for (const facility of activeOnly(listRecords("facilities"))) {
    insertRecord("priceList", { facilityId: facility.id, code: drug.id, name: `${drug.genericName} ${drug.strength} (${drug.unit})`, category: "drug", priceKobo: drug.priceKobo }, user.id, "price");
  }
  logAudit({ action: "create", resourceType: "Medication", resourceId: drug.id, facilityId: null, summary: `Added ${drug.genericName} ${drug.strength} (${drug.atcCode}) to the drug catalogue` });
  return drug;
}

/** Change a drug's details. Facility prices are changed on each price list, not here. */
export function updateDrug(id: ID, input: DrugInput): CatalogueDrug {
  const user = assertCan("pharmacy-stock", "update");
  const drug = findRecord("drugs", id);
  if (!drug) throw new NotFoundError("Drug", id);
  const fields = drugFields(input);
  assertNewDrug(fields.genericName, fields.strength, id);
  const saved = updateRecord("drugs", id, fields, user.id);
  logAudit({ action: "update", resourceType: "Medication", resourceId: id, facilityId: null, summary: `Edited ${saved.genericName} ${saved.strength} in the drug catalogue` });
  return saved;
}

/** Archive a drug (no new prescriptions or orders) or bring it back. */
export function setDrugArchived(id: ID, archived: boolean): CatalogueDrug {
  const user = assertCan("pharmacy-stock", "update");
  const drug = findRecord("drugs", id);
  if (!drug) throw new NotFoundError("Drug", id);
  const saved = setRecordStatus("drugs", id, archived ? "archived" : "active", user.id);
  logAudit({ action: "update", resourceType: "Medication", resourceId: id, facilityId: null, summary: `${archived ? "Archived" : "Restored"} ${drug.genericName} ${drug.strength} in the drug catalogue` });
  return saved;
}

// ─── Store items ────────────────────────────────────────────────────────

export function getItemCatalogue(search = "", showArchived = false): CatalogueItem[] {
  assertCan("inventory", "view");
  const q = search.trim().toLowerCase();
  return listRecords("supplyItems")
    .filter((i) => showArchived || i.recordStatus === "active")
    .filter((i) => !q || i.name.toLowerCase().includes(q) || i.category.includes(q))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function createSupplyItem(input: ItemInput): CatalogueItem {
  const user = assertCan("inventory", "update");
  const d = itemSchema.parse(input);
  if (listRecords("supplyItems").some((i) => i.name.toLowerCase() === d.name.toLowerCase())) throw new RuleError(`${d.name} is already in the catalogue.`);
  const item = insertRecord("supplyItems", { resourceType: "SupplyItem", facilityId: null, name: d.name, category: d.category, unit: d.unit, unitCostKobo: nairaToKobo(d.naira), reorderLevel: d.reorderLevel }, user.id, "item");
  logAudit({ action: "create", resourceType: "SupplyItem", resourceId: item.id, facilityId: null, summary: `Added ${item.name} to the store catalogue` });
  return item;
}

export function updateSupplyItem(id: ID, input: ItemInput): CatalogueItem {
  const user = assertCan("inventory", "update");
  if (!findRecord("supplyItems", id)) throw new NotFoundError("Item", id);
  const d = itemSchema.parse(input);
  if (listRecords("supplyItems").some((i) => i.id !== id && i.name.toLowerCase() === d.name.toLowerCase())) throw new RuleError(`${d.name} is already in the catalogue.`);
  const saved = updateRecord("supplyItems", id, { name: d.name, category: d.category, unit: d.unit, unitCostKobo: nairaToKobo(d.naira), reorderLevel: d.reorderLevel }, user.id);
  logAudit({ action: "update", resourceType: "SupplyItem", resourceId: id, facilityId: null, summary: `Edited ${saved.name} in the store catalogue` });
  return saved;
}

export function setSupplyItemArchived(id: ID, archived: boolean): CatalogueItem {
  const user = assertCan("inventory", "update");
  const item = findRecord("supplyItems", id);
  if (!item) throw new NotFoundError("Item", id);
  const saved = setRecordStatus("supplyItems", id, archived ? "archived" : "active", user.id);
  logAudit({ action: "update", resourceType: "SupplyItem", resourceId: id, facilityId: null, summary: `${archived ? "Archived" : "Restored"} ${item.name} in the store catalogue` });
  return saved;
}

/** How much is left across the facilities this user can see (shown before archiving). */
export function stockLeft(facilityIds: ID[], itemId: ID): number {
  return facilityIds.reduce((n, f) => n + availableQuantity(f, itemId), 0);
}
