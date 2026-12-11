/**
 * A wider ICD-10 reference used to fill in the code when a doctor adds a
 * diagnosis that is not on the main list. Each row: code, official name, then
 * other names doctors type. A real system would ask a terminology service.
 */
const REFERENCE: [code: string, name: string, ...also: string[]][] = [
  // Infections
  ["A01.0", "Typhoid fever", "typhoid", "enteric fever"],
  ["A06.0", "Acute amoebic dysentery", "amoebic dysentery", "amoebiasis"],
  ["A09", "Infectious gastroenteritis and colitis", "gastroenteritis", "diarrhoea and vomiting", "infective diarrhoea"],
  ["A15.0", "Tuberculosis of lung", "pulmonary tuberculosis", "tuberculosis", "tb", "ptb"],
  ["A33", "Tetanus neonatorum", "neonatal tetanus"],
  ["A35", "Other tetanus", "tetanus"],
  ["A36.9", "Diphtheria, unspecified", "diphtheria"],
  ["A37.9", "Whooping cough, unspecified", "whooping cough", "pertussis"],
  ["A39.0", "Meningococcal meningitis", "meningococcal meningitis", "cerebrospinal meningitis", "csm"],
  ["A46", "Erysipelas", "erysipelas"],
  ["A53.9", "Syphilis, unspecified", "syphilis"],
  ["A54.9", "Gonococcal infection, unspecified", "gonorrhoea", "gonorrhea"],
  ["A56.0", "Chlamydial infection of lower genitourinary tract", "chlamydia"],
  ["A90", "Dengue fever", "dengue"],
  ["A96.2", "Lassa fever", "lassa fever", "lassa"],
  ["A98.4", "Ebola virus disease", "ebola"],
  ["B01.9", "Varicella without complication", "chickenpox", "chicken pox", "varicella"],
  ["B02.9", "Zoster without complication", "shingles", "herpes zoster"],
  ["B05.9", "Measles without complication", "measles"],
  ["B15.9", "Hepatitis A without hepatic coma", "hepatitis a"],
  ["B16.9", "Acute hepatitis B", "acute hepatitis b"],
  ["B18.1", "Chronic viral hepatitis B", "hepatitis b", "chronic hepatitis b", "hbv"],
  ["B18.2", "Chronic viral hepatitis C", "hepatitis c", "hcv"],
  ["B26.9", "Mumps without complication", "mumps"],
  ["B35.0", "Tinea barbae and tinea capitis", "tinea capitis", "ringworm of the scalp"],
  ["B35.4", "Tinea corporis", "tinea corporis", "ringworm"],
  ["B37.3", "Candidiasis of vulva and vagina", "vaginal candidiasis", "vaginal thrush", "candida vaginitis"],
  ["B37.0", "Candidal stomatitis", "oral thrush"],
  ["B65.9", "Schistosomiasis, unspecified", "schistosomiasis", "bilharzia"],
  ["B76.9", "Hookworm disease, unspecified", "hookworm"],
  ["B77.9", "Ascariasis, unspecified", "ascariasis", "roundworm"],
  ["B82.9", "Intestinal parasitism, unspecified", "worm infestation", "intestinal worms", "helminthiasis"],
  ["B86", "Scabies", "scabies"],
  // Tumours
  ["C18.9", "Malignant neoplasm of colon, unspecified", "colon cancer", "colorectal cancer"],
  ["C22.0", "Liver cell carcinoma", "liver cancer", "hepatocellular carcinoma", "hcc"],
  ["C50.9", "Malignant neoplasm of breast, unspecified", "breast cancer", "carcinoma of the breast"],
  ["C53.9", "Malignant neoplasm of cervix uteri, unspecified", "cervical cancer", "cancer of the cervix"],
  ["C61", "Malignant neoplasm of prostate", "prostate cancer", "carcinoma of the prostate"],
  ["D17.9", "Benign lipomatous neoplasm, unspecified", "lipoma"],
  ["D24", "Benign neoplasm of breast", "fibroadenoma", "fibroadenoma of breast", "benign breast lump"],
  ["D25.9", "Leiomyoma of uterus, unspecified", "fibroids", "uterine fibroids", "fibroid", "leiomyoma"],
  ["D27", "Benign neoplasm of ovary", "ovarian cyst", "benign ovarian tumour"],
  // Blood
  ["D50.9", "Iron deficiency anaemia, unspecified", "iron deficiency anaemia", "iron deficiency anemia"],
  ["D57.0", "Sickle-cell anaemia with crisis", "sickle cell crisis", "vaso-occlusive crisis"],
  ["D57.1", "Sickle-cell anaemia without crisis", "sickle cell disease", "sickle cell anaemia", "sickle cell", "hbss"],
  ["D64.9", "Anaemia, unspecified", "anaemia", "anemia"],
  ["D69.6", "Thrombocytopenia, unspecified", "thrombocytopenia", "low platelets"],
  // Endocrine
  ["E03.9", "Hypothyroidism, unspecified", "hypothyroidism", "underactive thyroid"],
  ["E04.9", "Nontoxic goitre, unspecified", "goitre", "goiter"],
  ["E05.9", "Thyrotoxicosis, unspecified", "hyperthyroidism", "thyrotoxicosis", "overactive thyroid"],
  ["E10.9", "Type 1 diabetes mellitus without complications", "type 1 diabetes"],
  ["E11.1", "Type 2 diabetes mellitus with ketoacidosis", "diabetic ketoacidosis", "dka"],
  ["E16.2", "Hypoglycaemia, unspecified", "hypoglycaemia", "hypoglycemia", "low blood sugar"],
  ["E43", "Unspecified severe protein-energy malnutrition", "severe acute malnutrition", "sam", "kwashiorkor", "marasmus"],
  ["E66.9", "Obesity, unspecified", "obesity"],
  ["E78.5", "Hyperlipidaemia, unspecified", "hyperlipidaemia", "high cholesterol", "dyslipidaemia"],
  ["E86", "Volume depletion", "dehydration"],
  ["E87.1", "Hypo-osmolality and hyponatraemia", "hyponatraemia", "low sodium"],
  ["E87.6", "Hypokalaemia", "hypokalaemia", "low potassium"],
  // Mental health and nervous system
  ["F10.2", "Mental and behavioural disorders due to use of alcohol, dependence syndrome", "alcohol dependence", "alcoholism"],
  ["F20.9", "Schizophrenia, unspecified", "schizophrenia"],
  ["F31.9", "Bipolar affective disorder, unspecified", "bipolar disorder", "bipolar"],
  ["F32.9", "Depressive episode, unspecified", "depression"],
  ["F41.1", "Generalized anxiety disorder", "anxiety", "generalised anxiety disorder"],
  ["F84.0", "Childhood autism", "autism"],
  ["G40.9", "Epilepsy, unspecified", "epilepsy", "seizure disorder"],
  ["G43.9", "Migraine, unspecified", "migraine"],
  ["G44.2", "Tension-type headache", "tension headache"],
  ["G51.0", "Bell's palsy", "bell's palsy", "bells palsy", "facial palsy"],
  ["G56.0", "Carpal tunnel syndrome", "carpal tunnel syndrome"],
  ["G62.9", "Polyneuropathy, unspecified", "peripheral neuropathy", "neuropathy"],
  ["G80.9", "Cerebral palsy, unspecified", "cerebral palsy"],
  // Eye and ear
  ["H10.9", "Conjunctivitis, unspecified", "conjunctivitis", "apollo", "pink eye"],
  ["H25.9", "Senile cataract, unspecified", "cataract"],
  ["H40.9", "Glaucoma, unspecified", "glaucoma"],
  ["H52.1", "Myopia", "myopia", "short sight"],
  ["H60.9", "Otitis externa, unspecified", "otitis externa"],
  ["H66.9", "Otitis media, unspecified", "otitis media", "ear infection"],
  ["H61.2", "Impacted cerumen", "ear wax", "impacted wax"],
  // Heart and circulation
  ["I11.9", "Hypertensive heart disease without heart failure", "hypertensive heart disease"],
  ["I20.9", "Angina pectoris, unspecified", "angina"],
  ["I48", "Atrial fibrillation and flutter", "atrial fibrillation", "af"],
  ["I50.9", "Heart failure, unspecified", "heart failure", "congestive cardiac failure", "ccf"],
  ["I63.9", "Cerebral infarction, unspecified", "ischaemic stroke"],
  ["I64", "Stroke, not specified as haemorrhage or infarction", "stroke", "cva", "cerebrovascular accident"],
  ["I80.2", "Phlebitis and thrombophlebitis of other deep vessels of lower extremities", "deep vein thrombosis", "dvt"],
  ["I83.9", "Varicose veins of lower extremities without ulcer or inflammation", "varicose veins"],
  ["I84.9", "Unspecified haemorrhoids without complication", "haemorrhoids", "hemorrhoids", "piles"],
  ["I26.9", "Pulmonary embolism without mention of acute cor pulmonale", "pulmonary embolism", "pe"],
  // Breathing
  ["J00", "Acute nasopharyngitis [common cold]", "common cold", "cold", "coryza"],
  ["J01.9", "Acute sinusitis, unspecified", "sinusitis"],
  ["J02.9", "Acute pharyngitis, unspecified", "pharyngitis", "sore throat"],
  ["J03.9", "Acute tonsillitis, unspecified", "tonsillitis"],
  ["J11.1", "Influenza with other respiratory manifestations", "influenza", "flu"],
  ["J20.9", "Acute bronchitis, unspecified", "bronchitis"],
  ["J21.9", "Acute bronchiolitis, unspecified", "bronchiolitis"],
  ["J30.4", "Allergic rhinitis, unspecified", "allergic rhinitis", "catarrh"],
  ["J44.9", "Chronic obstructive pulmonary disease, unspecified", "copd", "chronic obstructive pulmonary disease"],
  ["J90", "Pleural effusion, not elsewhere classified", "pleural effusion"],
  // Digestive
  ["K02.9", "Dental caries, unspecified", "dental caries", "tooth decay"],
  ["K04.7", "Periapical abscess without sinus", "dental abscess", "tooth abscess"],
  ["K21.9", "Gastro-oesophageal reflux disease without oesophagitis", "gerd", "gord", "acid reflux", "reflux"],
  ["K25.9", "Gastric ulcer, unspecified", "gastric ulcer", "stomach ulcer"],
  ["K27.9", "Peptic ulcer, site unspecified", "peptic ulcer disease", "pud", "ulcer"],
  ["K29.7", "Gastritis, unspecified", "gastritis"],
  ["K35.8", "Acute appendicitis, other and unspecified", "appendicitis", "acute appendicitis"],
  ["K40.9", "Unilateral or unspecified inguinal hernia", "inguinal hernia", "hernia"],
  ["K42.9", "Umbilical hernia without obstruction or gangrene", "umbilical hernia"],
  ["K56.6", "Other and unspecified intestinal obstruction", "intestinal obstruction", "bowel obstruction"],
  ["K59.0", "Constipation", "constipation"],
  ["K70.3", "Alcoholic cirrhosis of liver", "alcoholic cirrhosis"],
  ["K74.6", "Other and unspecified cirrhosis of liver", "cirrhosis", "liver cirrhosis"],
  ["K81.0", "Acute cholecystitis", "cholecystitis"],
  ["K85.9", "Acute pancreatitis, unspecified", "pancreatitis"],
  ["K92.2", "Gastrointestinal haemorrhage, unspecified", "gi bleed", "gastrointestinal bleeding"],
  // Skin
  ["L01.0", "Impetigo", "impetigo"],
  ["L02.9", "Cutaneous abscess, furuncle and carbuncle, unspecified", "abscess", "boil", "furuncle"],
  ["L03.9", "Cellulitis, unspecified", "cellulitis"],
  ["L20.9", "Atopic dermatitis, unspecified", "eczema", "atopic dermatitis"],
  ["L23.9", "Allergic contact dermatitis, unspecified cause", "contact dermatitis"],
  ["L50.9", "Urticaria, unspecified", "urticaria", "hives"],
  ["L70.0", "Acne vulgaris", "acne"],
  ["L80", "Vitiligo", "vitiligo"],
  ["L89.9", "Pressure ulcer of unspecified grade", "pressure sore", "bed sore", "pressure ulcer"],
  ["L91.0", "Hypertrophic scar", "keloid"],
  // Bones and joints
  ["M10.9", "Gout, unspecified", "gout"],
  ["M06.9", "Rheumatoid arthritis, unspecified", "rheumatoid arthritis"],
  ["M17.9", "Gonarthrosis, unspecified", "knee osteoarthritis", "osteoarthritis of the knee"],
  ["M19.9", "Arthrosis, unspecified", "osteoarthritis", "arthritis"],
  ["M54.5", "Low back pain", "low back pain", "lower back pain", "backache"],
  ["M54.2", "Cervicalgia", "neck pain"],
  ["M79.1", "Myalgia", "myalgia", "muscle pain"],
  ["M81.9", "Osteoporosis, unspecified", "osteoporosis"],
  ["M86.9", "Osteomyelitis, unspecified", "osteomyelitis"],
  // Kidney, urinary and reproductive
  ["N10", "Acute tubulo-interstitial nephritis", "pyelonephritis", "acute pyelonephritis"],
  ["N20.0", "Calculus of kidney", "kidney stone", "renal stone", "nephrolithiasis"],
  ["N40", "Hyperplasia of prostate", "benign prostatic hyperplasia", "bph", "enlarged prostate"],
  ["N45.9", "Orchitis and epididymitis without abscess", "epididymitis", "orchitis"],
  ["N60.1", "Diffuse cystic mastopathy", "fibrocystic breast disease"],
  ["N61", "Inflammatory disorders of breast", "mastitis", "breast abscess"],
  ["N63", "Unspecified lump in breast", "breast lump"],
  ["N70.9", "Salpingitis and oophoritis, unspecified", "salpingitis"],
  ["N73.9", "Female pelvic inflammatory disease, unspecified", "pelvic inflammatory disease", "pid"],
  ["N76.0", "Acute vaginitis", "vaginitis", "vaginal discharge"],
  ["N80.9", "Endometriosis, unspecified", "endometriosis"],
  ["N83.2", "Other and unspecified ovarian cysts", "ovarian cysts"],
  ["N92.0", "Excessive and frequent menstruation with regular cycle", "menorrhagia", "heavy periods"],
  ["N94.6", "Dysmenorrhoea, unspecified", "dysmenorrhoea", "painful periods", "period pain"],
  ["N97.9", "Female infertility, unspecified", "female infertility", "infertility"],
  ["N46", "Male infertility", "male infertility"],
  ["E28.2", "Polycystic ovarian syndrome", "pcos", "polycystic ovary syndrome", "polycystic ovaries"],
  // Pregnancy and newborn
  ["O00.9", "Ectopic pregnancy, unspecified", "ectopic pregnancy", "ectopic"],
  ["O03.9", "Spontaneous abortion, complete or unspecified, without complication", "miscarriage", "spontaneous abortion"],
  ["O20.0", "Threatened abortion", "threatened miscarriage", "threatened abortion"],
  ["O21.0", "Mild hyperemesis gravidarum", "hyperemesis gravidarum", "hyperemesis"],
  ["O24.4", "Diabetes mellitus arising in pregnancy", "gestational diabetes"],
  ["O15.9", "Eclampsia, unspecified as to time period", "eclampsia"],
  ["O44.1", "Placenta praevia with haemorrhage", "placenta praevia", "placenta previa"],
  ["O45.9", "Premature separation of placenta, unspecified", "placental abruption", "abruptio placentae"],
  ["O42.9", "Premature rupture of membranes, unspecified", "premature rupture of membranes", "prom"],
  ["O60.1", "Preterm labour with preterm delivery", "preterm labour", "preterm labor"],
  ["O82.9", "Delivery by caesarean section, unspecified", "caesarean section", "c-section"],
  ["O85", "Puerperal sepsis", "puerperal sepsis"],
  ["P07.3", "Other preterm infants", "prematurity", "preterm baby"],
  ["P36.9", "Bacterial sepsis of newborn, unspecified", "neonatal sepsis"],
  ["P59.9", "Neonatal jaundice, unspecified", "neonatal jaundice", "newborn jaundice"],
  // Symptoms
  ["R05", "Cough", "cough"],
  ["R10.4", "Other and unspecified abdominal pain", "abdominal pain", "stomach pain"],
  ["R11", "Nausea and vomiting", "vomiting", "nausea"],
  ["R50.9", "Fever, unspecified", "fever", "pyrexia"],
  ["R51", "Headache", "headache"],
  ["R55", "Syncope and collapse", "fainting", "syncope", "collapse"],
  ["R56.0", "Febrile convulsions", "febrile convulsion", "febrile seizure"],
  ["R07.4", "Chest pain, unspecified", "chest pain"],
  ["R42", "Dizziness and giddiness", "dizziness", "vertigo"],
  ["R53", "Malaise and fatigue", "fatigue", "tiredness", "weakness"],
  // Injuries and poisoning
  ["S52.5", "Fracture of lower end of radius", "colles fracture", "wrist fracture"],
  ["S72.0", "Fracture of neck of femur", "hip fracture", "fractured neck of femur"],
  ["S82.2", "Fracture of shaft of tibia", "tibial fracture", "fractured tibia"],
  ["S93.4", "Sprain and strain of ankle", "ankle sprain", "sprained ankle"],
  ["T14.1", "Open wound of unspecified body region", "laceration", "cut", "open wound"],
  ["T30.0", "Burn of unspecified body region, unspecified degree", "burn", "burns"],
  ["T63.0", "Toxic effect of snake venom", "snake bite", "snakebite"],
  ["T78.2", "Anaphylactic shock, unspecified", "anaphylaxis", "anaphylactic shock"],
  ["W54", "Bitten or struck by dog", "dog bite"],
  // Other reasons for a visit
  ["Z00.0", "General medical examination", "medical check-up", "routine check", "medical examination"],
  ["Z23", "Need for immunization against single bacterial diseases", "immunisation", "vaccination"],
  ["Z71.1", "Person with feared complaint in whom no diagnosis is made", "worried well"],
];

/** Lower case, no punctuation, single spaces: "Bell's Palsy" → "bells palsy" */
function clean(text: string): string {
  return text.toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}

export interface Icd10Suggestion {
  code: string;
  /** The official ICD-10 name for that code */
  name: string;
}

/**
 * Find the ICD-10 code for a diagnosis name. An exact name or other name wins;
 * otherwise the row where every typed word appears. Returns undefined if unsure.
 */
export function suggestIcd10Code(diagnosis: string): Icd10Suggestion | undefined {
  const typed = clean(diagnosis);
  if (typed.length < 3) return undefined;
  const rows = REFERENCE.map(([code, name, ...also]) => ({ code, name, names: [name, ...also].map(clean) }));
  const exact = rows.find((r) => r.names.includes(typed));
  if (exact) return { code: exact.code, name: exact.name };
  // Every typed word (3+ letters) must appear in one of the row's names; the shortest name wins
  const words = typed.split(" ").filter((w) => w.length >= 3);
  if (words.length === 0) return undefined;
  const matches = rows
    .flatMap((r) => r.names.filter((n) => words.every((w) => n.split(" ").some((part) => part.startsWith(w)))).map((n) => ({ r, n })))
    .sort((a, b) => a.n.length - b.n.length);
  return matches[0] ? { code: matches[0].r.code, name: matches[0].r.name } : undefined;
}
