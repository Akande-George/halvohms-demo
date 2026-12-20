/**
 * Lab tests and vital signs with LOINC codes, UCUM units and adult reference ranges.
 * Ranges are typical adult values for the demo, not clinical guidance.
 */
import type { Coding, Interpretation, LabTest, LabTestField, ReferenceRange, ResultDefinition } from "@/lib/types";
import { nairaToKobo } from "@/lib/utils/money";

/** Short helper so the table below stays readable. */
function numeric(
  loinc: string,
  name: string,
  shortName: string,
  specimen: LabTest["specimen"],
  unit: string,
  range: ReferenceRange,
  naira: number,
  extra: Partial<LabTest> = {},
): LabTest {
  return {
    id: `lab-${loinc}`,
    loinc,
    name,
    shortName,
    specimen,
    resultType: "numeric",
    unit,
    referenceRange: range,
    priceKobo: nairaToKobo(naira),
    turnaroundHours: 4,
    ...extra,
  };
}

function coded(
  loinc: string,
  name: string,
  shortName: string,
  specimen: LabTest["specimen"],
  options: string[],
  normalOption: string | undefined,
  naira: number,
): LabTest {
  return {
    id: `lab-${loinc}`,
    loinc,
    name,
    shortName,
    specimen,
    resultType: "coded",
    options,
    normalOption,
    priceKobo: nairaToKobo(naira),
    turnaroundHours: 2,
  };
}

const POS_NEG = ["Negative", "Positive"];

const SINGLE_TESTS: LabTest[] = [
  // Haematology
  numeric("718-7", "Hemoglobin [Mass/volume] in Blood", "Haemoglobin", "blood", "g/dL", { low: 12, high: 17.5 }, 2500, { criticalLow: 7, criticalHigh: 20 }),
  numeric("4544-3", "Hematocrit [Volume Fraction] of Blood by Automated count", "PCV / haematocrit", "blood", "%", { low: 36, high: 50 }, 1500, { criticalLow: 21 }),
  numeric("6690-2", "Leukocytes [#/volume] in Blood by Automated count", "White cell count", "blood", "10*3/uL", { low: 4, high: 11 }, 2000, { criticalLow: 2, criticalHigh: 30 }),
  numeric("777-3", "Platelets [#/volume] in Blood by Automated count", "Platelets", "blood", "10*3/uL", { low: 150, high: 400 }, 2000, { criticalLow: 50, criticalHigh: 1000 }),
  numeric("789-8", "Erythrocytes [#/volume] in Blood by Automated count", "Red cell count", "blood", "10*6/uL", { low: 4.2, high: 5.9 }, 1500),
  numeric("787-2", "MCV [Entitic volume] by Automated count", "MCV", "blood", "fL", { low: 80, high: 100 }, 1500),
  numeric("770-8", "Neutrophils/100 leukocytes in Blood by Automated count", "Neutrophils %", "blood", "%", { low: 40, high: 75 }, 1500),
  numeric("736-9", "Lymphocytes/100 leukocytes in Blood by Automated count", "Lymphocytes %", "blood", "%", { low: 20, high: 45 }, 1500),
  numeric("4537-7", "Erythrocyte sedimentation rate by Westergren method", "ESR", "blood", "mm/h", { low: 0, high: 20 }, 2000),
  numeric("5902-2", "Prothrombin time (PT)", "Prothrombin time", "plasma", "s", { low: 11, high: 13.5 }, 6000),
  numeric("6301-6", "INR in Platelet poor plasma by Coagulation assay", "INR", "plasma", "{INR}", { low: 0.8, high: 1.2 }, 6000, { criticalHigh: 5 }),
  coded("883-9", "ABO group [Type] in Blood", "Blood group (ABO)", "blood", ["A", "B", "AB", "O"], undefined, 2000),
  coded("10331-7", "Rh [Type] in Blood", "Rhesus factor", "blood", ["Positive", "Negative"], undefined, 1500),
  // Malaria and infections
  coded("32700-7", "Malaria parasites identified in Blood by Light microscopy", "Malaria parasite (MP)", "blood", ["Not seen", "Seen +", "Seen ++", "Seen +++"], "Not seen", 1500),
  coded("5196-1", "Hepatitis B virus surface Ag [Presence] in Serum by Immunoassay", "HBsAg", "serum", POS_NEG, "Negative", 3000),
  coded("16128-1", "Hepatitis C virus Ab [Presence] in Serum", "HCV antibody", "serum", POS_NEG, "Negative", 3500),
  coded("31201-7", "HIV 1+2 Ab [Presence] in Serum", "HIV 1 and 2 screen", "serum", ["Non-reactive", "Reactive"], "Non-reactive", 3000),
  coded("2106-3", "Choriogonadotropin (pregnancy test) [Presence] in Urine", "Urine pregnancy test", "urine", POS_NEG, undefined, 1500),
  numeric("1988-5", "C reactive protein [Mass/volume] in Serum or Plasma", "CRP", "serum", "mg/L", { low: 0, high: 10 }, 7000),
  // Diabetes
  numeric("2345-7", "Glucose [Mass/volume] in Serum or Plasma", "Random blood sugar", "plasma", "mg/dL", { low: 70, high: 140 }, 1500, { criticalLow: 45, criticalHigh: 400, turnaroundHours: 1 }),
  numeric("1558-6", "Fasting glucose [Mass/volume] in Serum or Plasma", "Fasting blood sugar", "plasma", "mg/dL", { low: 70, high: 99 }, 1500, { criticalLow: 45, criticalHigh: 400, turnaroundHours: 1 }),
  numeric("4548-4", "Hemoglobin A1c/Hemoglobin.total in Blood", "HbA1c", "blood", "%", { low: 4, high: 5.6 }, 12000, { turnaroundHours: 24 }),
  // Kidney and electrolytes
  numeric("2160-0", "Creatinine [Mass/volume] in Serum or Plasma", "Creatinine", "serum", "mg/dL", { low: 0.6, high: 1.3 }, 3500, { criticalHigh: 10 }),
  numeric("3094-0", "Urea nitrogen [Mass/volume] in Serum or Plasma", "Urea (BUN)", "serum", "mg/dL", { low: 7, high: 20 }, 3000),
  numeric("2951-2", "Sodium [Moles/volume] in Serum or Plasma", "Sodium", "serum", "mmol/L", { low: 135, high: 145 }, 2500, { criticalLow: 120, criticalHigh: 160 }),
  numeric("2823-3", "Potassium [Moles/volume] in Serum or Plasma", "Potassium", "serum", "mmol/L", { low: 3.5, high: 5.1 }, 2500, { criticalLow: 2.5, criticalHigh: 6.5 }),
  numeric("2075-0", "Chloride [Moles/volume] in Serum or Plasma", "Chloride", "serum", "mmol/L", { low: 98, high: 107 }, 2500),
  numeric("1963-8", "Bicarbonate [Moles/volume] in Serum or Plasma", "Bicarbonate", "serum", "mmol/L", { low: 22, high: 29 }, 2500),
  numeric("17861-6", "Calcium [Mass/volume] in Serum or Plasma", "Calcium", "serum", "mg/dL", { low: 8.5, high: 10.5 }, 3000),
  numeric("3084-1", "Urate [Mass/volume] in Serum or Plasma", "Uric acid", "serum", "mg/dL", { low: 3.4, high: 7 }, 3000),
  // Liver
  numeric("1742-6", "Alanine aminotransferase [Enzymatic activity/volume] in Serum or Plasma", "ALT", "serum", "U/L", { low: 7, high: 56 }, 3000),
  numeric("1920-8", "Aspartate aminotransferase [Enzymatic activity/volume] in Serum or Plasma", "AST", "serum", "U/L", { low: 10, high: 40 }, 3000),
  numeric("6768-6", "Alkaline phosphatase [Enzymatic activity/volume] in Serum or Plasma", "ALP", "serum", "U/L", { low: 44, high: 147 }, 3000),
  numeric("2324-2", "Gamma glutamyl transferase [Enzymatic activity/volume] in Serum or Plasma", "GGT", "serum", "U/L", { low: 9, high: 48 }, 3500),
  numeric("1975-2", "Bilirubin.total [Mass/volume] in Serum or Plasma", "Total bilirubin", "serum", "mg/dL", { low: 0.1, high: 1.2 }, 2500),
  numeric("1968-7", "Bilirubin.direct [Mass/volume] in Serum or Plasma", "Direct bilirubin", "serum", "mg/dL", { low: 0, high: 0.3 }, 2500),
  numeric("1751-7", "Albumin [Mass/volume] in Serum or Plasma", "Albumin", "serum", "g/dL", { low: 3.5, high: 5 }, 2500),
  numeric("2885-2", "Protein [Mass/volume] in Serum or Plasma", "Total protein", "serum", "g/dL", { low: 6, high: 8.3 }, 2500),
  // Lipids
  numeric("2093-3", "Cholesterol [Mass/volume] in Serum or Plasma", "Total cholesterol", "serum", "mg/dL", { high: 200, text: "< 200" }, 3500),
  numeric("2571-8", "Triglyceride [Mass/volume] in Serum or Plasma", "Triglycerides", "serum", "mg/dL", { high: 150, text: "< 150" }, 3500),
  numeric("2085-9", "Cholesterol in HDL [Mass/volume] in Serum or Plasma", "HDL cholesterol", "serum", "mg/dL", { low: 40, text: "> 40" }, 3500),
  numeric("13457-7", "Cholesterol in LDL [Mass/volume] in Serum or Plasma by calculation", "LDL cholesterol", "serum", "mg/dL", { high: 100, text: "< 100" }, 3500),
  // Hormones and markers
  numeric("3016-3", "Thyrotropin [Units/volume] in Serum or Plasma", "TSH", "serum", "m[IU]/L", { low: 0.4, high: 4 }, 9000, { turnaroundHours: 24 }),
  numeric("3024-7", "Thyroxine (T4) free [Mass/volume] in Serum or Plasma", "Free T4", "serum", "ng/dL", { low: 0.8, high: 1.8 }, 9000, { turnaroundHours: 24 }),
  numeric("2857-1", "Prostate specific Ag [Mass/volume] in Serum or Plasma", "PSA", "serum", "ng/mL", { low: 0, high: 4 }, 10000, { turnaroundHours: 24 }),
  numeric("10839-9", "Troponin I.cardiac [Mass/volume] in Serum or Plasma", "Troponin I", "serum", "ng/mL", { low: 0, high: 0.04 }, 15000, { criticalHigh: 0.4, turnaroundHours: 1 }),
  numeric("2276-4", "Ferritin [Mass/volume] in Serum or Plasma", "Ferritin", "serum", "ng/mL", { low: 20, high: 250 }, 9000, { turnaroundHours: 24 }),
  // Urinalysis (test strip)
  numeric("5803-2", "pH of Urine by Test strip", "Urine pH", "urine", "[pH]", { low: 4.5, high: 8 }, 500),
  numeric("5811-5", "Specific gravity of Urine by Test strip", "Urine specific gravity", "urine", "1", { low: 1.005, high: 1.03 }, 500),
  coded("5804-0", "Protein [Mass/volume] in Urine by Test strip", "Urine protein", "urine", ["Negative", "Trace", "1+", "2+", "3+"], "Negative", 500),
  coded("5792-7", "Glucose [Mass/volume] in Urine by Test strip", "Urine glucose", "urine", ["Negative", "Trace", "1+", "2+", "3+"], "Negative", 500),
  // Quick tests at the bedside, in clinic or in the community (point of care)
  { ...coded("70569-9", "Plasmodium falciparum Ag [Presence] in Blood by Rapid immunoassay", "Malaria RDT", "blood", POS_NEG, "Negative", 1000), pointOfCare: true },
  { ...numeric("41653-7", "Glucose [Mass/volume] in Capillary blood by Glucometer", "Finger-prick blood glucose", "blood", "mg/dL", { low: 70, high: 140 }, 500, { criticalLow: 45, criticalHigh: 400, turnaroundHours: 0 }), pointOfCare: true },
  { ...coded("68961-2", "HIV 1+2 Ab [Presence] in Serum, Plasma or Blood by Rapid immunoassay", "HIV rapid test", "blood", ["Non-reactive", "Reactive"], "Non-reactive", 1500), pointOfCare: true },
];

/** A result field built from a single test in the list above, so panels reuse the same codes and ranges. */
function fieldOf(loinc: string): LabTestField {
  const t = SINGLE_TESTS.find((x) => x.loinc === loinc)!;
  return { code: t.loinc, codeSystem: "LOINC", name: t.shortName, resultType: t.resultType, unit: t.unit, referenceRange: t.referenceRange, criticalLow: t.criticalLow, criticalHigh: t.criticalHigh, options: t.options, normalOption: t.normalOption };
}

/** A test with several results, each a field. */
function panel(loinc: string, name: string, shortName: string, specimen: LabTest["specimen"], fieldCodes: string[], naira: number, extra: Partial<LabTest> = {}): LabTest {
  return { id: `lab-${loinc}`, loinc, name, shortName, specimen, resultType: "numeric", priceKobo: nairaToKobo(naira), turnaroundHours: 4, fields: fieldCodes.map(fieldOf), ...extra };
}

/** Panels: one order, several results (FHIR: one DiagnosticReport with an Observation per field). */
const PANELS: LabTest[] = [
  panel("58410-2", "CBC panel - Blood by Automated count", "Full blood count (FBC)", "blood", ["718-7", "4544-3", "6690-2", "777-3", "789-8", "787-2", "770-8", "736-9"], 6000),
  panel("24321-2", "Basic metabolic 2000 panel - Serum or Plasma", "Electrolytes, urea and creatinine (E/U/Cr)", "serum", ["2951-2", "2823-3", "2075-0", "1963-8", "3094-0", "2160-0"], 9000),
  panel("24325-3", "Hepatic function 2000 panel - Serum or Plasma", "Liver function tests (LFT)", "serum", ["1742-6", "1920-8", "6768-6", "1975-2", "1968-7", "1751-7", "2885-2"], 12000),
  panel("57698-3", "Lipid panel with direct LDL - Serum or Plasma", "Lipid profile", "serum", ["2093-3", "2571-8", "2085-9", "13457-7"], 10000),
  panel("24357-6", "Urinalysis macro (dipstick) panel - Urine", "Urinalysis (dipstick)", "urine", ["5803-2", "5811-5", "5804-0", "5792-7"], 1500, { pointOfCare: true, turnaroundHours: 0 }),
];

/** Single tests that also count as point-of-care (the urine pregnancy test is done in clinic) */
const ALSO_POINT_OF_CARE = new Set(["2106-3"]);

export const LAB_TESTS: LabTest[] = [...SINGLE_TESTS.map((t) => (ALSO_POINT_OF_CARE.has(t.loinc) ? { ...t, pointOfCare: true } : t)), ...PANELS];

/** Vital signs, recorded as Observations with category "vital-signs". */
export const VITAL_SIGNS = {
  systolic: { code: "8480-6", display: "Systolic blood pressure", unit: "mm[Hg]", range: { low: 90, high: 139 } },
  diastolic: { code: "8462-4", display: "Diastolic blood pressure", unit: "mm[Hg]", range: { low: 60, high: 89 } },
  heartRate: { code: "8867-4", display: "Heart rate", unit: "/min", range: { low: 60, high: 100 } },
  respiratoryRate: { code: "9279-1", display: "Respiratory rate", unit: "/min", range: { low: 12, high: 20 } },
  temperature: { code: "8310-5", display: "Body temperature", unit: "Cel", range: { low: 36.1, high: 37.5 } },
  spo2: { code: "59408-5", display: "Oxygen saturation in Arterial blood by Pulse oximetry", unit: "%", range: { low: 95, high: 100 } },
  weight: { code: "29463-7", display: "Body weight", unit: "kg", range: {} },
  height: { code: "8302-2", display: "Body height", unit: "cm", range: {} },
  bmi: { code: "39156-5", display: "Body mass index (BMI) [Ratio]", unit: "kg/m2", range: { low: 18.5, high: 24.9 } },
} satisfies Record<string, { code: string; display: string; unit: string; range: ReferenceRange }>;

export type VitalSignKey = keyof typeof VITAL_SIGNS;

/** Short names for vital signs on screens, keyed by LOINC code. */
export const VITAL_SHORT_NAMES: Record<string, string> = {
  "8480-6": "BP systolic",
  "8462-4": "BP diastolic",
  "8867-4": "Pulse",
  "9279-1": "Respiration",
  "8310-5": "Temperature",
  "59408-5": "Oxygen (SpO₂)",
  "29463-7": "Weight",
  "8302-2": "Height",
  "39156-5": "BMI",
};

/** Friendly unit labels for UCUM codes the UI shows. */
export const UCUM_DISPLAY: Record<string, string> = {
  "10*3/uL": "×10³/µL",
  "10*6/uL": "×10⁶/µL",
  "m[IU]/L": "mIU/L",
  "mm[Hg]": "mmHg",
  Cel: "°C",
  "{INR}": "",
  "[pH]": "",
  "1": "",
};

export function unitLabel(ucum: string | undefined): string {
  if (!ucum) return "";
  return UCUM_DISPLAY[ucum] ?? ucum;
}

export function findLabTest(idOrLoinc: string): LabTest | undefined {
  return LAB_TESTS.find((t) => t.id === idOrLoinc || t.loinc === idOrLoinc);
}

export function labCoding(test: LabTest): Coding {
  return { system: test.codeSystem ?? "LOINC", code: test.loinc, display: test.name };
}

/**
 * The result boxes of a test: its fields for a panel, or the test itself as
 * one field. Result entry and sign-off work with fields, so both kinds look the same.
 */
export function resultFields(test: LabTest): LabTestField[] {
  if (test.fields?.length) return test.fields;
  return [{ code: test.loinc, codeSystem: test.codeSystem ?? "LOINC", name: test.shortName, resultType: test.resultType, unit: test.unit, referenceRange: test.referenceRange, criticalLow: test.criticalLow, criticalHigh: test.criticalHigh, options: test.options, normalOption: test.normalOption }];
}

export function fieldCoding(field: LabTestField): Coding {
  return { system: field.codeSystem, code: field.code, display: field.name };
}

/**
 * Work out the abnormal flag for a result.
 * Numeric: compares with the range and critical limits. Coded: anything other than the normal option is "A".
 */
export function interpret(test: ResultDefinition, value: number | string): Interpretation | undefined {
  if (test.resultType === "coded") {
    if (!test.normalOption) return undefined;
    return value === test.normalOption ? "N" : "A";
  }
  const n = Number(value);
  if (Number.isNaN(n)) return undefined;
  if (test.criticalLow !== undefined && n < test.criticalLow) return "LL";
  if (test.criticalHigh !== undefined && n > test.criticalHigh) return "HH";
  const { low, high } = test.referenceRange ?? {};
  if (low !== undefined && n < low) return "L";
  if (high !== undefined && n > high) return "H";
  return "N";
}

/** A reference range as text: "3.5 – 5.1", "< 200", "> 60", or the range's own wording. */
export function rangeLabel(range: ReferenceRange | undefined): string {
  if (!range) return "";
  if (range.text) return range.text;
  if (range.low !== undefined && range.high !== undefined) return `${range.low} – ${range.high}`;
  if (range.high !== undefined) return `< ${range.high}`;
  if (range.low !== undefined) return `> ${range.low}`;
  return "";
}

/** Same idea for vital signs. */
export function interpretVital(key: VitalSignKey, value: number): Interpretation | undefined {
  const range: ReferenceRange = VITAL_SIGNS[key].range;
  if (range.low === undefined && range.high === undefined) return undefined;
  if (range.low !== undefined && value < range.low) return "L";
  if (range.high !== undefined && value > range.high) return "H";
  return "N";
}
