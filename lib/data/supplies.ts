/**
 * Store and consumables billing: supplies used on a patient (a cannula, a
 * giving set) come out of the facility's stock and go on the patient's bill
 * in one step, so stock and billing always agree.
 */
import type { ID, InvoiceLine, Kobo } from "@/lib/types";
import { BILLABLE_SUPPLIES } from "@/lib/codes/inventory-items";
import { findInventoryItem } from "./catalogue";
import { newId } from "@/lib/utils/ids";
import { assertCan, assertFacilityAccess } from "./access";
import { logAudit } from "./audit";
import { postCharge, priceFor } from "./billing";
import { RuleError } from "./errors";
import { loadEncounter } from "./encounters";
import { assertEnoughStock, availableQuantity, takeStock } from "./inventory";
import { listRecords } from "./records";

export interface SupplyOption {
  itemId: ID;
  code: string;
  name: string;
  unit: string;
  priceKobo: Kobo;
  inStock: number;
}

/** Supplies that can be charged at this facility, with today's stock. */
export function getSupplyOptions(facilityId: ID): SupplyOption[] {
  const user = assertCan("encounters", "view");
  assertFacilityAccess(user, facilityId, "That facility");
  return BILLABLE_SUPPLIES.flatMap((s) => {
    const item = findInventoryItem(s.itemId);
    const price = priceFor(facilityId, s.code);
    if (!item || !price) return [];
    return [{ itemId: s.itemId, code: s.code, name: item.name, unit: item.unit, priceKobo: price.priceKobo, inStock: availableQuantity(facilityId, s.itemId) }];
  });
}

/** Supplies already charged on this visit or admission. */
export function getSuppliesUsed(encounterId: ID): InvoiceLine[] {
  const user = assertCan("encounters", "view");
  // Only for visits at a facility the user works at
  assertFacilityAccess(user, loadEncounter(encounterId).facilityId, "This visit");
  return listRecords("invoices")
    .filter((i) => i.encounterId === encounterId && i.invoiceStatus !== "void")
    .flatMap((i) => i.lines.filter((l) => l.category === "consumable"));
}

/** Take supplies from stock and add them to the patient's bill. All or nothing. */
export function chargeSupplies(encounterId: ID, lines: { itemId: ID; quantity: number }[]): InvoiceLine[] {
  const user = assertCan("encounters", "update");
  const encounter = loadEncounter(encounterId);
  assertFacilityAccess(user, encounter.facilityId, "This visit");
  if (encounter.encounterStatus === "finished" || encounter.encounterStatus === "cancelled") throw new RuleError("This visit has ended. Add supplies to the bill at the cash office.");
  const wanted = lines.filter((l) => l.quantity > 0);
  if (wanted.length === 0) throw new RuleError("Enter how many of at least one item were used.");
  if (wanted.some((l) => !Number.isInteger(l.quantity) || l.quantity > 50)) throw new RuleError("Use whole numbers up to 50.");
  const options = new Map(getSupplyOptions(encounter.facilityId).map((o) => [o.itemId, o]));
  if (wanted.some((l) => !options.has(l.itemId))) throw new RuleError("Choose supplies from the list.");

  // Check every line first so nothing is half charged
  assertEnoughStock(encounter.facilityId, wanted.map((l) => ({ itemType: "item", itemId: l.itemId, quantity: l.quantity })));
  const deliveryId = newId("sup");
  const charged = wanted.map((l) => {
    const option = options.get(l.itemId)!;
    takeStock(encounter.facilityId, "item", l.itemId, l.quantity, "patient-use", `Used for patient, visit ${encounter.id}`, user.id);
    return postCharge({ patientId: encounter.patientId, facilityId: encounter.facilityId, encounterId, category: "consumable", code: option.code, description: option.name, quantity: l.quantity, sourceType: "SupplyDelivery", sourceId: `${deliveryId}-${l.itemId}` }, user.id).line;
  });
  logAudit({
    action: "create",
    resourceType: "SupplyDelivery",
    resourceId: deliveryId,
    patientId: encounter.patientId,
    facilityId: encounter.facilityId,
    summary: `Charged supplies: ${charged.map((c) => `${c.description} × ${c.quantity}`).join(", ")}`,
  });
  return charged;
}
