/**
 * ICD-10 (WHO edition) diagnoses common in Nigerian hospitals.
 * A real system would load the full code set; this short list is enough to demo search.
 */
import type { Coding } from "@/lib/types";

export interface Icd10Code {
  code: string;
  display: string;
}

export const ICD10_CODES: Icd10Code[] = [
  { code: "B50.9", display: "Plasmodium falciparum malaria, unspecified" },
  { code: "B54", display: "Unspecified malaria" },
  { code: "A01.0", display: "Typhoid fever" },
  { code: "A09", display: "Diarrhoea and gastroenteritis of presumed infectious origin" },
  { code: "A15.0", display: "Tuberculosis of lung, confirmed by sputum microscopy" },
  { code: "B24", display: "Unspecified human immunodeficiency virus [HIV] disease" },
  { code: "D57.0", display: "Sickle-cell anaemia with crisis" },
  { code: "D57.1", display: "Sickle-cell anaemia without crisis" },
  { code: "D64.9", display: "Anaemia, unspecified" },
  { code: "E11.9", display: "Type 2 diabetes mellitus without complications" },
  { code: "E66.9", display: "Obesity, unspecified" },
  { code: "E86", display: "Volume depletion" },
  { code: "G40.9", display: "Epilepsy, unspecified" },
  { code: "H10.9", display: "Conjunctivitis, unspecified" },
  { code: "I10", display: "Essential (primary) hypertension" },
  { code: "I50.9", display: "Heart failure, unspecified" },
  { code: "J06.9", display: "Acute upper respiratory infection, unspecified" },
  { code: "J18.9", display: "Pneumonia, unspecified" },
  { code: "J45.9", display: "Asthma, unspecified" },
  { code: "K29.7", display: "Gastritis, unspecified" },
  { code: "K35.8", display: "Acute appendicitis, other and unspecified" },
  { code: "K80.2", display: "Calculus of gallbladder without cholecystitis" },
  { code: "L03.9", display: "Cellulitis, unspecified" },
  { code: "M54.5", display: "Low back pain" },
  { code: "N18.9", display: "Chronic kidney disease, unspecified" },
  { code: "N39.0", display: "Urinary tract infection, site not specified" },
  { code: "N40", display: "Hyperplasia of prostate" },
  { code: "O14.9", display: "Pre-eclampsia, unspecified" },
  { code: "O80.9", display: "Single spontaneous delivery, unspecified" },
  { code: "O82.9", display: "Delivery by caesarean section, unspecified" },
  { code: "R50.9", display: "Fever, unspecified" },
  { code: "Z34.9", display: "Supervision of normal pregnancy, unspecified" },
];

/** Turn a code like "I10" into a FHIR Coding. Throws if the code is unknown. */
export function icd10(code: string): Coding {
  const found = ICD10_CODES.find((c) => c.code === code);
  if (!found) throw new Error(`Unknown ICD-10 code: ${code}`);
  return { system: "ICD-10", code: found.code, display: found.display };
}

/** Search by code or words in the description. */
export function searchIcd10(query: string, limit = 10): Icd10Code[] {
  const q = query.trim().toLowerCase();
  if (!q) return ICD10_CODES.slice(0, limit);
  return ICD10_CODES.filter(
    (c) => c.code.toLowerCase().startsWith(q) || c.display.toLowerCase().includes(q),
  ).slice(0, limit);
}
