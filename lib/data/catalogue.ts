/**
 * Read-only access to the code lists (ICD-10, LOINC lab tests, ATC drugs,
 * procedures, imaging). Pages import these from lib/data so that a real
 * terminology service can replace lib/codes later without page changes.
 */
export { ICD10_CODES, icd10, searchIcd10, type Icd10Code } from "@/lib/codes/icd10";
export { LAB_TESTS, VITAL_SIGNS, findLabTest, interpret, interpretVital, labCoding, unitLabel, type VitalSignKey } from "@/lib/codes/loinc";
export { DRUGS, ALLERGY_CLASSES, drugCoding, drugLabel, findDrug, searchDrugs } from "@/lib/codes/atc";
export { IMAGING_TESTS, PROCEDURES, SERVICE_FEES, findImagingTest, findProcedure, imagingCoding, procedureCoding } from "@/lib/codes/procedures";
export { INVENTORY_ITEMS, findInventoryItem } from "@/lib/codes/inventory-items";

import { LAB_TESTS } from "@/lib/codes/loinc";
import type { LabTest } from "@/lib/types";

/**
 * Names doctors use for groups of tests, and the LOINC tests in each group.
 * Typing "FBC" offers haemoglobin, white cells, platelets and the rest.
 */
const LAB_GROUPS: { words: string[]; loinc: string[] }[] = [
  { words: ["fbc", "full blood count", "cbc", "complete blood count"], loinc: ["718-7", "4544-3", "6690-2", "777-3", "789-8", "787-2", "770-8", "736-9"] },
  { words: ["e/u/cr", "eucr", "electrolytes", "kidney function", "renal function", "u&e"], loinc: ["2951-2", "2823-3", "2075-0", "1963-8", "3094-0", "2160-0"] },
  { words: ["lft", "liver function"], loinc: ["1742-6", "1920-8", "6768-6", "2324-2", "1975-2", "1968-7", "1751-7", "2885-2"] },
  { words: ["lipid", "lipid profile", "fasting lipids"], loinc: ["2093-3", "2571-8", "2085-9", "13457-7"] },
  { words: ["tft", "thyroid function"], loinc: ["3016-3", "3024-7"] },
  { words: ["clotting", "coagulation"], loinc: ["5902-2", "6301-6"] },
  { words: ["urinalysis", "urine dipstick"], loinc: ["5803-2", "5811-5", "5804-0", "5792-7"] },
  { words: ["blood sugar", "sugar", "glucose", "rbs", "fbs"], loinc: ["2345-7", "1558-6", "4548-4"] },
  { words: ["grouping", "group and crossmatch", "blood group"], loinc: ["883-9", "10331-7"] },
  { words: ["retroviral", "rvs", "hiv"], loinc: ["31201-7"] },
];

/** Search lab tests by short name, full LOINC name, LOINC code or a group name like "FBC". */
export function searchLabTests(query: string, limit = 15): LabTest[] {
  const q = query.trim().toLowerCase();
  if (!q) return LAB_TESTS.slice(0, limit);
  const fromGroups = LAB_GROUPS.filter((g) => g.words.some((w) => w.startsWith(q) || q.startsWith(w))).flatMap((g) => g.loinc);
  const byName = LAB_TESTS.filter(
    (t) => t.shortName.toLowerCase().includes(q) || t.name.toLowerCase().includes(q) || t.loinc.startsWith(q),
  );
  const grouped = fromGroups.map((code) => LAB_TESTS.find((t) => t.loinc === code)).filter((t): t is LabTest => !!t);
  // Group matches first, then name matches, without repeats
  return [...new Set([...grouped, ...byName])].slice(0, limit);
}
