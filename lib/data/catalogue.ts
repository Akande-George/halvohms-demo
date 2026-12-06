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

/** Search lab tests by short name, full LOINC name or LOINC code. */
export function searchLabTests(query: string, limit = 15): LabTest[] {
  const q = query.trim().toLowerCase();
  if (!q) return LAB_TESTS.slice(0, limit);
  return LAB_TESTS.filter(
    (t) => t.shortName.toLowerCase().includes(q) || t.name.toLowerCase().includes(q) || t.loinc.startsWith(q),
  ).slice(0, limit);
}
