/** Non-drug stock items: consumables, lab reagents and linen. */
import type { InventoryItem } from "@/lib/types";
import { nairaToKobo } from "@/lib/utils/money";

function item(
  id: string,
  name: string,
  category: InventoryItem["category"],
  unit: string,
  naira: number,
  reorderLevel: number,
): InventoryItem {
  return { id: `item-${id}`, name, category, unit, unitCostKobo: nairaToKobo(naira), reorderLevel };
}

export const INVENTORY_ITEMS: InventoryItem[] = [
  item("gloves", "Examination gloves (medium)", "consumable", "box of 100", 4500, 40),
  item("surg-gloves", "Sterile surgical gloves, size 7.5", "consumable", "pair", 450, 200),
  item("syringe-5", "Syringe 5 mL with needle", "consumable", "piece", 80, 1000),
  item("cannula-20", "IV cannula 20G", "consumable", "piece", 350, 300),
  item("giving-set", "IV giving set", "consumable", "piece", 400, 300),
  item("gauze", "Gauze swabs 10 × 10 cm", "consumable", "pack of 100", 2500, 50),
  item("cotton", "Cotton wool 500 g", "consumable", "roll", 2200, 40),
  item("plaster", "Adhesive plaster 7.5 cm", "consumable", "roll", 1500, 40),
  item("edta", "EDTA blood sample bottle", "consumable", "piece", 60, 1000),
  item("mp-rdt", "Malaria rapid test kit", "reagent", "kit of 25", 12500, 20),
  item("glucose-strips", "Glucometer test strips", "reagent", "pack of 50", 9000, 20),
  item("giemsa", "Giemsa stain 500 mL", "reagent", "bottle", 15000, 5),
  item("urine-strips", "Urinalysis test strips (10 parameters)", "reagent", "tub of 100", 11000, 10),
  item("bedsheet", "Bed sheet (single)", "linen", "piece", 6000, 60),
  item("gown", "Patient gown", "linen", "piece", 4500, 60),
  item("case-note", "Patient case note folder", "stationery", "piece", 300, 200),
];

export function findInventoryItem(id: string): InventoryItem | undefined {
  return INVENTORY_ITEMS.find((i) => i.id === id);
}

/**
 * Supplies charged to the patient when used on them (store and consumables billing).
 * Each is taken from the facility's stock in its own unit and billed per unit.
 */
export const BILLABLE_SUPPLIES: { itemId: string; code: string; naira: number }[] = [
  { itemId: "item-syringe-5", code: "SUP-SYRINGE-5", naira: 200 },
  { itemId: "item-cannula-20", code: "SUP-CANNULA-20", naira: 800 },
  { itemId: "item-giving-set", code: "SUP-GIVING-SET", naira: 1000 },
  { itemId: "item-surg-gloves", code: "SUP-SURG-GLOVES", naira: 1000 },
];
