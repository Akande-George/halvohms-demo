/**
 * Smart encounter forms: a starting structure for the SOAP note by specialty,
 * plus the diagnoses (ICD-10) and tests (LOINC) doctors most often need for it.
 * Picking a form fills only the empty parts of the note, so nothing typed is lost.
 */
import type { SoapNote } from "@/lib/types";

export interface EncounterForm {
  id: string;
  name: string;
  /** Who it is for, shown under the name */
  use: string;
  soap: SoapNote;
  /** ICD-10 codes offered as one-click diagnoses */
  diagnoses: string[];
  /** LOINC codes offered as one-click lab orders */
  tests: string[];
}

export const ENCOUNTER_FORMS: EncounterForm[] = [
  {
    id: "general",
    name: "General outpatient",
    use: "Any adult visit",
    soap: {
      subjective: "Presenting complaint:\nDuration:\nHistory of presenting complaint:\nDrugs taken before coming:\nPast medical history:\nAllergies:",
      objective: "General: (pallor, jaundice, dehydration)\nChest:\nCardiovascular:\nAbdomen:\nOther findings:",
      assessment: "Impression:",
      plan: "Investigations:\nTreatment:\nAdvice given:\nReview in:",
    },
    diagnoses: ["B54", "J06.9", "R50.9", "K29.7"],
    tests: ["32700-7", "718-7", "2345-7"],
  },
  {
    id: "febrile",
    name: "Fever and malaria",
    use: "Febrile illness in adults and children",
    soap: {
      subjective: "Fever for: days\nChills or rigors:\nHeadache, body pains:\nVomiting or diarrhoea:\nAntimalarials already taken:\nSleeps under a treated net:",
      objective: "Temperature:\nPallor:\nJaundice:\nNeck stiffness:\nSpleen:\nDanger signs (convulsions, unable to drink, altered consciousness):",
      assessment: "Impression: (uncomplicated or severe malaria, typhoid, other)",
      plan: "Malaria test (microscopy or RDT):\nAntimalarial:\nAntipyretic:\nReturn at once if danger signs:",
    },
    diagnoses: ["B50.9", "B54", "A01.0", "R50.9"],
    tests: ["32700-7", "718-7", "6690-2"],
  },
  {
    id: "chronic",
    name: "Hypertension and diabetes review",
    use: "Chronic disease clinic",
    soap: {
      subjective: "Adherence to medicines:\nHome readings:\nSymptoms (headache, chest pain, breathlessness, polyuria, numbness):\nDiet and exercise:",
      objective: "BP (two readings):\nWeight and BMI:\nFeet (pulses, sensation, ulcers):\nFundi:",
      assessment: "Control: (at target or not)\nComplications:",
      plan: "Medicines (change or continue):\nTests due (HbA1c, creatinine, lipids):\nLifestyle advice:\nNext review:",
    },
    diagnoses: ["I10", "E11.9", "E78.5", "N18.9"],
    tests: ["1558-6", "4548-4", "2160-0", "2093-3"],
  },
  {
    id: "paediatrics",
    name: "Paediatrics",
    use: "Children under 16",
    soap: {
      subjective: "Brought by:\nComplaint and duration:\nFeeding:\nUrine output:\nImmunisations up to date:\nBirth and developmental history:",
      objective: "Weight (kg) and centile:\nMUAC:\nHydration:\nChest:\nDanger signs:",
      assessment: "Impression:\nNutritional status:",
      plan: "Treatment (dose by weight):\nCatch-up immunisations:\nCounselling to mother or carer:\nReview in:",
    },
    diagnoses: ["B50.9", "A09", "J18.9", "E43"],
    tests: ["32700-7", "718-7", "6690-2"],
  },
  {
    id: "obstetrics",
    name: "Obstetrics and gynaecology",
    use: "Pregnancy problems and women's health",
    soap: {
      subjective: "LMP:\nGravida and para:\nGestational age:\nBleeding, pain, leaking liquor:\nFetal movements:\nPrevious caesarean section:",
      objective: "BP:\nPallor and oedema:\nFundal height (cm):\nLie and presentation:\nFetal heart rate:\nSpeculum or vaginal examination:",
      assessment: "Impression:",
      plan: "Investigations (Hb, urinalysis, scan):\nTreatment:\nRefer to antenatal clinic or labour ward:",
    },
    diagnoses: ["O14.9", "O21.0", "O99.0", "N73.9"],
    tests: ["718-7", "5804-0", "2106-3", "31201-7"],
  },
  {
    id: "surgery",
    name: "Surgical review",
    use: "Surgical outpatient and pre-operation",
    soap: {
      subjective: "Complaint and duration:\nPain (site, character, radiation):\nBowel and bladder:\nPrevious operations and anaesthesia:",
      objective: "General condition:\nAbdomen (tenderness, guarding, masses, hernial orifices):\nDigital rectal examination:\nWound (if any):",
      assessment: "Impression:\nFit for surgery (ASA grade):",
      plan: "Investigations (FBC, electrolytes, group and save):\nBook theatre:\nConsent:\nAnalgesia:",
    },
    diagnoses: ["K35.8", "K40.9", "K80.2", "R10.4"],
    tests: ["718-7", "2951-2", "883-9", "5902-2"],
  },
  {
    id: "ophthalmology",
    name: "Eye clinic",
    use: "Eye complaints",
    soap: {
      subjective: "Which eye:\nRedness, pain, discharge:\nBlurred vision since:\nGlasses:\nDiabetes or hypertension:",
      objective: "Visual acuity right:\nVisual acuity left:\nLids and conjunctiva:\nCornea:\nPupils:\nFundus:",
      assessment: "Impression:",
      plan: "Treatment:\nRefraction:\nReview in:",
    },
    diagnoses: ["H10.9", "E11.9", "I10"],
    tests: ["2345-7"],
  },
];

export function findEncounterForm(id: string): EncounterForm | undefined {
  return ENCOUNTER_FORMS.find((f) => f.id === id);
}
