/**
 * Blood bank rules: the components a blood bank keeps, how long each lasts
 * on the shelf, what each costs, and which blood groups can safely receive
 * which (ABO and RhD compatibility).
 */
import type { BloodComponent, BloodGroup } from "@/lib/types";

export const BLOOD_GROUPS: BloodGroup[] = ["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"];

export interface BloodComponentDef {
  id: BloodComponent;
  name: string;
  short: string;
  /** Shelf life from collection, in days */
  shelfLifeDays: number;
  /** Usual bag volume */
  volumeMl: number;
  /** Price list code for one unit */
  chargeCode: string;
  /** Plasma follows plasma rules (the reverse of red cells) */
  plasma: boolean;
  /** Fewer available units than this is "low stock" for each group (0 = no alert; plasma keeps a year, so only red cells are watched) */
  minUnits: number;
}

export const BLOOD_COMPONENTS: BloodComponentDef[] = [
  { id: "whole-blood", name: "Whole blood", short: "WB", shelfLifeDays: 35, volumeMl: 450, chargeCode: "BLOOD-WB", plasma: false, minUnits: 0 },
  { id: "packed-red-cells", name: "Packed red cells", short: "PRC", shelfLifeDays: 42, volumeMl: 280, chargeCode: "BLOOD-PRC", plasma: false, minUnits: 2 },
  { id: "platelets", name: "Platelets", short: "PLT", shelfLifeDays: 5, volumeMl: 50, chargeCode: "BLOOD-PLT", plasma: false, minUnits: 0 },
  { id: "fresh-frozen-plasma", name: "Fresh frozen plasma", short: "FFP", shelfLifeDays: 365, volumeMl: 250, chargeCode: "BLOOD-FFP", plasma: true, minUnits: 0 },
  { id: "cryoprecipitate", name: "Cryoprecipitate", short: "Cryo", shelfLifeDays: 365, volumeMl: 15, chargeCode: "BLOOD-CRYO", plasma: true, minUnits: 0 },
];

export function bloodComponent(id: BloodComponent): BloodComponentDef {
  return BLOOD_COMPONENTS.find((c) => c.id === id)!;
}

/**
 * The fewest available units of a group before it counts as low stock.
 * O+ is about half of Nigerians, so it needs a bigger buffer; rare groups
 * (RhD negative, AB) keep one unit.
 */
export function minUnitsFor(group: BloodGroup, component: BloodComponentDef): number {
  if (component.minUnits === 0) return 0;
  if (group === "O+") return component.minUnits * 2;
  return group.endsWith("-") || group.startsWith("AB") ? 1 : component.minUnits;
}

const abo = (g: BloodGroup) => g.slice(0, -1) as "O" | "A" | "B" | "AB";
const rhPositive = (g: BloodGroup) => g.endsWith("+");

/**
 * Can a patient of group `recipient` safely get this donor unit?
 * Red cells: the donor's A and B must be ones the patient has (O gives to
 * all), and RhD-negative patients get RhD-negative blood.
 * Whole blood carries plasma too, so it must be the same ABO group.
 * Plasma is the other way round (AB plasma gives to all); RhD does not matter.
 */
export function isCompatible(recipient: BloodGroup, donor: BloodGroup, component: BloodComponent): boolean {
  const r = abo(recipient);
  const d = abo(donor);
  if (bloodComponent(component).plasma) return d === "AB" || d === r;
  if (!rhPositive(recipient) && rhPositive(donor)) return false;
  if (component === "whole-blood") return d === r;
  return d === "O" || d === r || r === "AB";
}

/** "an A+ patient", "a B+ patient": A, AB and O groups are read starting with a vowel sound */
export function withArticle(group: string): string {
  return `${group.startsWith("B") ? "a" : "an"} ${group}`;
}
