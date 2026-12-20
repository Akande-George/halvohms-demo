/**
 * Access to the code lists (ICD-10, LOINC lab tests, procedures, imaging) and
 * the group's drug and store-item catalogues. Pages import these from lib/data
 * so that a real terminology service can replace lib/codes later.
 *
 * Drugs and store items are stored records (seeded from lib/codes), so admins
 * can add, edit and archive them; see catalogue-admin.ts.
 */
export { ICD10_CODES, type Icd10Code } from "@/lib/codes/icd10";
// Look-ups and search cover the built-in list and diagnoses added by doctors
export { addDiagnosisCode, allDiagnosisCodes, icd10, searchIcd10 } from "./diagnosis-codes";
export { suggestIcd10Code, type Icd10Suggestion } from "@/lib/codes/icd10-reference";
export { LAB_TESTS, VITAL_SIGNS, interpret, interpretVital, labCoding, unitLabel, type VitalSignKey } from "@/lib/codes/loinc";
export { ALLERGY_CLASSES, drugCoding, drugLabel } from "@/lib/codes/atc";
export { IMAGING_TESTS, PROCEDURES, SERVICE_FEES, findImagingTest, findProcedure, imagingCoding, procedureCoding } from "@/lib/codes/procedures";

import { allLabTests } from "./lab-catalogue";
import type { CatalogueDrug, CatalogueItem, LabTest } from "@/lib/types";
import { activeOnly, findRecord, listRecords } from "./records";

// ─── Drugs and store items (stored catalogues) ──────────────────────────

/** Drugs that can be prescribed and stocked now (archived ones are left out). */
export function allDrugs(): CatalogueDrug[] {
  return activeOnly(listRecords("drugs"));
}

/** Any drug by id, archived ones too, so old prescriptions still show their names. */
export function findDrug(id: string): CatalogueDrug | undefined {
  return findRecord("drugs", id);
}

/** Search generic names, brand names and ATC codes among active drugs. */
export function searchDrugs(query: string, limit = 10): CatalogueDrug[] {
  const q = query.trim().toLowerCase();
  const drugs = allDrugs();
  if (!q) return drugs.slice(0, limit);
  return drugs
    .filter((d) => d.genericName.toLowerCase().includes(q) || d.brandNames.some((b) => b.toLowerCase().includes(q)) || d.atcCode.toLowerCase().startsWith(q))
    .slice(0, limit);
}

/** Store items in use now (archived ones are left out). */
export function allSupplyItems(): CatalogueItem[] {
  return activeOnly(listRecords("supplyItems"));
}

/** Any store item by id, archived ones too. */
export function findInventoryItem(id: string): CatalogueItem | undefined {
  return findRecord("supplyItems", id);
}

/**
 * Names doctors use for groups of tests, and the LOINC tests in each group.
 * Typing "FBC" offers haemoglobin, white cells, platelets and the rest.
 */
const LAB_GROUPS: { words: string[]; loinc: string[] }[] = [
  { words: ["fbc", "full blood count", "cbc", "complete blood count"], loinc: ["58410-2", "718-7", "4544-3", "6690-2", "777-3", "789-8", "787-2", "770-8", "736-9"] },
  { words: ["e/u/cr", "eucr", "electrolytes", "kidney function", "renal function", "u&e"], loinc: ["24321-2", "2951-2", "2823-3", "2075-0", "1963-8", "3094-0", "2160-0"] },
  { words: ["lft", "liver function"], loinc: ["24325-3", "1742-6", "1920-8", "6768-6", "2324-2", "1975-2", "1968-7", "1751-7", "2885-2"] },
  { words: ["lipid", "lipid profile", "fasting lipids"], loinc: ["57698-3", "2093-3", "2571-8", "2085-9", "13457-7"] },
  { words: ["tft", "thyroid function"], loinc: ["3016-3", "3024-7"] },
  { words: ["clotting", "coagulation"], loinc: ["5902-2", "6301-6"] },
  { words: ["urinalysis", "urine dipstick"], loinc: ["24357-6", "5803-2", "5811-5", "5804-0", "5792-7"] },
  { words: ["blood sugar", "sugar", "glucose", "rbs", "fbs"], loinc: ["2345-7", "1558-6", "4548-4", "41653-7"] },
  { words: ["grouping", "group and crossmatch", "blood group"], loinc: ["883-9", "10331-7"] },
  { words: ["retroviral", "rvs", "hiv"], loinc: ["31201-7", "68961-2"] },
];

/**
 * Search lab tests by short name, full LOINC name, LOINC code or a group name like "FBC".
 * Includes tests the hospital added. `pointOfCareOnly` limits it to quick bedside tests.
 */
export function searchLabTests(query: string, limit = 15, options: { pointOfCareOnly?: boolean } = {}): LabTest[] {
  const q = query.trim().toLowerCase();
  const tests = allLabTests().filter((t) => !options.pointOfCareOnly || t.pointOfCare);
  if (!q) return tests.slice(0, limit);
  const fromGroups = LAB_GROUPS.filter((g) => g.words.some((w) => w.startsWith(q) || q.startsWith(w))).flatMap((g) => g.loinc);
  const byName = tests.filter(
    (t) => t.shortName.toLowerCase().includes(q) || t.name.toLowerCase().includes(q) || t.loinc.startsWith(q),
  );
  const grouped = fromGroups.map((code) => tests.find((t) => t.loinc === code)).filter((t): t is LabTest => !!t);
  // Group matches first, then name matches, without repeats
  return [...new Set([...grouped, ...byName])].slice(0, limit);
}
