/**
 * ICD-10 (WHO edition) diagnoses common in Nigerian hospitals.
 * A real system would load the full code set; this short list is enough to demo search.
 */
import type { Coding } from "@/lib/types";

export interface Icd10Code {
  code: string;
  display: string;
}

/** Common diagnoses in Nigerian outpatient, maternity, children's and emergency care. */
export const ICD10_CODES: Icd10Code[] = [
  { code: "A01.0", display: "Typhoid fever" },
  { code: "A06.0", display: "Acute amoebic dysentery" },
  { code: "A09", display: "Diarrhoea and gastroenteritis of presumed infectious origin" },
  { code: "A15.0", display: "Tuberculosis of lung, confirmed by sputum microscopy" },
  { code: "A53.9", display: "Syphilis, unspecified" },
  { code: "A90", display: "Dengue fever [classical dengue]" },
  { code: "A96.2", display: "Lassa fever" },
  { code: "B01.9", display: "Varicella without complication" },
  { code: "B05.9", display: "Measles without complication" },
  { code: "B24", display: "Unspecified human immunodeficiency virus [HIV] disease" },
  { code: "B35.4", display: "Tinea corporis" },
  { code: "B37.3", display: "Candidiasis of vulva and vagina" },
  { code: "B50.9", display: "Plasmodium falciparum malaria, unspecified" },
  { code: "B54", display: "Unspecified malaria" },
  { code: "B65.9", display: "Schistosomiasis, unspecified" },
  { code: "B77.9", display: "Ascariasis, unspecified" },
  { code: "B86", display: "Scabies" },
  { code: "D57.0", display: "Sickle-cell anaemia with crisis" },
  { code: "D57.1", display: "Sickle-cell anaemia without crisis" },
  { code: "D64.9", display: "Anaemia, unspecified" },
  { code: "E05.9", display: "Thyrotoxicosis, unspecified" },
  { code: "E10.9", display: "Type 1 diabetes mellitus without complications" },
  { code: "E11.6", display: "Type 2 diabetes mellitus with other specified complications" },
  { code: "E11.9", display: "Type 2 diabetes mellitus without complications" },
  { code: "E43", display: "Unspecified severe protein-energy malnutrition" },
  { code: "E66.9", display: "Obesity, unspecified" },
  { code: "E78.5", display: "Hyperlipidaemia, unspecified" },
  { code: "E86", display: "Volume depletion" },
  { code: "F32.9", display: "Depressive episode, unspecified" },
  { code: "F41.1", display: "Generalised anxiety disorder" },
  { code: "G40.9", display: "Epilepsy, unspecified" },
  { code: "G43.9", display: "Migraine, unspecified" },
  { code: "G44.2", display: "Tension-type headache" },
  { code: "H10.9", display: "Conjunctivitis, unspecified" },
  { code: "H66.9", display: "Otitis media, unspecified" },
  { code: "I10", display: "Essential (primary) hypertension" },
  { code: "I50.9", display: "Heart failure, unspecified" },
  { code: "I63.9", display: "Cerebral infarction, unspecified" },
  { code: "I64", display: "Stroke, not specified as haemorrhage or infarction" },
  { code: "J02.9", display: "Acute pharyngitis, unspecified" },
  { code: "J03.9", display: "Acute tonsillitis, unspecified" },
  { code: "J06.9", display: "Acute upper respiratory infection, unspecified" },
  { code: "J18.9", display: "Pneumonia, unspecified" },
  { code: "J20.9", display: "Acute bronchitis, unspecified" },
  { code: "J30.4", display: "Allergic rhinitis, unspecified" },
  { code: "J45.9", display: "Asthma, unspecified" },
  { code: "K02.9", display: "Dental caries, unspecified" },
  { code: "K21.9", display: "Gastro-oesophageal reflux disease without oesophagitis" },
  { code: "K25.9", display: "Gastric ulcer, unspecified" },
  { code: "K29.7", display: "Gastritis, unspecified" },
  { code: "K35.8", display: "Acute appendicitis, other and unspecified" },
  { code: "K40.9", display: "Inguinal hernia, without obstruction or gangrene" },
  { code: "K59.0", display: "Constipation" },
  { code: "K80.2", display: "Calculus of gallbladder without cholecystitis" },
  { code: "L03.9", display: "Cellulitis, unspecified" },
  { code: "L20.9", display: "Atopic dermatitis, unspecified" },
  { code: "L50.9", display: "Urticaria, unspecified" },
  { code: "M10.9", display: "Gout, unspecified" },
  { code: "M17.9", display: "Gonarthrosis (knee osteoarthritis), unspecified" },
  { code: "M54.5", display: "Low back pain" },
  { code: "N18.9", display: "Chronic kidney disease, unspecified" },
  { code: "N20.0", display: "Calculus of kidney" },
  { code: "N39.0", display: "Urinary tract infection, site not specified" },
  { code: "N40", display: "Hyperplasia of prostate" },
  { code: "N73.9", display: "Female pelvic inflammatory disease, unspecified" },
  { code: "N92.0", display: "Excessive and frequent menstruation with regular cycle" },
  { code: "N97.9", display: "Female infertility, unspecified" },
  { code: "O03.9", display: "Spontaneous abortion, complete or unspecified, without complication" },
  { code: "O14.9", display: "Pre-eclampsia, unspecified" },
  { code: "O21.0", display: "Mild hyperemesis gravidarum" },
  { code: "O24.4", display: "Diabetes mellitus arising in pregnancy" },
  { code: "O80.9", display: "Single spontaneous delivery, unspecified" },
  { code: "O82.9", display: "Delivery by caesarean section, unspecified" },
  { code: "O99.0", display: "Anaemia complicating pregnancy, childbirth and the puerperium" },
  { code: "P59.9", display: "Neonatal jaundice, unspecified" },
  { code: "R10.4", display: "Other and unspecified abdominal pain" },
  { code: "R50.9", display: "Fever, unspecified" },
  { code: "R51", display: "Headache" },
  { code: "R56.0", display: "Febrile convulsions" },
  { code: "S06.0", display: "Concussion" },
  { code: "S52.5", display: "Fracture of lower end of radius" },
  { code: "S61.9", display: "Open wound of wrist and hand, part unspecified" },
  { code: "T14.9", display: "Injury, unspecified" },
  { code: "T63.0", display: "Toxic effect of snake venom" },
  { code: "Z00.0", display: "General medical examination" },
  { code: "Z23", display: "Need for immunisation against single bacterial diseases" },
  { code: "Z30.0", display: "General counselling and advice on contraception" },
  { code: "Z34.9", display: "Supervision of normal pregnancy, unspecified" },
  // Used on death certificates (WHO medical certificate of cause of death)
  { code: "A41.9", display: "Sepsis, unspecified" },
  { code: "I21.9", display: "Acute myocardial infarction, unspecified" },
  { code: "I46.9", display: "Cardiac arrest, unspecified" },
  { code: "J96.0", display: "Acute respiratory failure" },
  { code: "N17.9", display: "Acute kidney failure, unspecified" },
  { code: "O72.1", display: "Other immediate postpartum haemorrhage" },
  { code: "P21.9", display: "Birth asphyxia, unspecified" },
  { code: "R57.0", display: "Cardiogenic shock" },
  { code: "R57.1", display: "Hypovolaemic shock" },
  { code: "R96.0", display: "Instantaneous death" },
  { code: "R99", display: "Other ill-defined and unspecified causes of mortality" },
  { code: "S06.9", display: "Intracranial injury, unspecified" },
  { code: "V89.2", display: "Person injured in motor-vehicle accident, traffic" },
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
