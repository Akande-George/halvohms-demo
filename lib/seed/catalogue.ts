/**
 * The group's drug and store-item catalogues start from the code lists in
 * lib/codes. After that they are ordinary records: admins can add, edit and
 * archive entries, and the code lists are only the starting point.
 */
import { DRUGS } from "@/lib/codes/atc";
import { INVENTORY_ITEMS } from "@/lib/codes/inventory-items";
import { stamp, type SeedContext } from "./context";

export function seedCatalogue(ctx: SeedContext): void {
  const at = new Date(Date.UTC(ctx.now.getUTCFullYear(), 0, 2)).toISOString();
  for (const drug of DRUGS) ctx.db.drugs.push({ ...drug, resourceType: "Medication", ...stamp(null, at) });
  for (const item of INVENTORY_ITEMS) ctx.db.supplyItems.push({ ...item, resourceType: "SupplyItem", ...stamp(null, at) });
}
