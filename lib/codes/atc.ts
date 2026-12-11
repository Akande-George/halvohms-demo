/**
 * Drug formulary: generic name first, WHO ATC code, strength, form and route.
 * Prices are per stock unit in naira (converted to kobo), typical for a private
 * Nigerian hospital pharmacy in 2026. Fake demo prices.
 */
import type { Coding, DoseForm, Drug, Route } from "@/lib/types";
import { nairaToKobo } from "@/lib/utils/money";

function d(
  id: string,
  genericName: string,
  atcCode: string,
  strength: string,
  form: DoseForm,
  route: Route,
  unit: string,
  defaultFrequency: string,
  naira: number,
  brandNames: string[] = [],
  options: { reorderLevel?: number; controlled?: boolean } = {},
): Drug {
  return {
    id: `drug-${id}`,
    genericName,
    brandNames,
    atcCode,
    strength,
    form,
    route,
    unit,
    defaultFrequency,
    priceKobo: nairaToKobo(naira),
    reorderLevel: options.reorderLevel ?? 50,
    controlled: options.controlled ?? false,
  };
}

/** The main formulary. Its stock is seeded with random amounts (see seedStock). */
const MAIN_DRUGS: Drug[] = [
  // Antimalarials
  d("al", "Artemether + lumefantrine", "P01BF01", "20 mg/120 mg", "tablet", "oral", "pack of 24", "BD for 3 days", 4500, ["Coartem", "Lonart"], { reorderLevel: 40 }),
  d("artesunate-inj", "Artesunate", "P01BE03", "60 mg", "injection", "IV", "vial", "At 0, 12, 24 h then daily", 3500, ["Larinate"], { reorderLevel: 30 }),
  d("sp", "Sulfadoxine + pyrimethamine", "P01BD51", "500 mg/25 mg", "tablet", "oral", "pack of 3", "Single dose (IPTp)", 1200, ["Fansidar"]),
  // Antibiotics
  d("amox-500", "Amoxicillin", "J01CA04", "500 mg", "capsule", "oral", "capsule", "TDS", 120, ["Amoxil"], { reorderLevel: 300 }),
  d("amox-susp", "Amoxicillin", "J01CA04", "125 mg/5 mL", "suspension", "oral", "bottle 100 mL", "TDS", 1800, ["Amoxil"]),
  d("coamox", "Amoxicillin + clavulanic acid", "J01CR02", "625 mg", "tablet", "oral", "tablet", "BD", 650, ["Augmentin"], { reorderLevel: 150 }),
  d("ampiclox", "Ampicillin + cloxacillin", "J01CR50", "500 mg", "capsule", "oral", "capsule", "QDS", 150, ["Ampiclox"]),
  d("cipro", "Ciprofloxacin", "J01MA02", "500 mg", "tablet", "oral", "tablet", "BD", 150, ["Ciprotab"], { reorderLevel: 200 }),
  d("metro-tab", "Metronidazole", "P01AB01", "400 mg", "tablet", "oral", "tablet", "TDS", 50, ["Flagyl"], { reorderLevel: 300 }),
  d("metro-iv", "Metronidazole", "J01XD01", "500 mg/100 mL", "infusion", "IV", "bottle", "8 hourly", 1200, ["Flagyl IV"]),
  d("ceftriaxone", "Ceftriaxone", "J01DD04", "1 g", "injection", "IV", "vial", "Daily", 1500, ["Rocephin"], { reorderLevel: 100 }),
  d("cefuroxime", "Cefuroxime", "J01DC02", "500 mg", "tablet", "oral", "tablet", "BD", 700, ["Zinnat"]),
  d("azithro", "Azithromycin", "J01FA10", "500 mg", "tablet", "oral", "tablet", "Daily for 3 days", 800, ["Zithromax"]),
  d("doxy", "Doxycycline", "J01AA02", "100 mg", "capsule", "oral", "capsule", "BD", 80, ["Vibramycin"]),
  d("cotrim", "Sulfamethoxazole + trimethoprim", "J01EE01", "800 mg/160 mg", "tablet", "oral", "tablet", "BD", 60, ["Septrin"]),
  d("genta", "Gentamicin", "J01GB03", "80 mg/2 mL", "injection", "IM", "ampoule", "8 hourly", 300),
  d("nitrofurantoin", "Nitrofurantoin", "J01XE01", "100 mg", "capsule", "oral", "capsule", "BD for 5 days", 150),
  // Antifungals and antiparasitics
  d("fluconazole", "Fluconazole", "J02AC01", "150 mg", "capsule", "oral", "capsule", "Single dose", 500, ["Diflucan"]),
  d("clotrimazole", "Clotrimazole", "D01AC01", "1%", "cream", "topical", "tube 20 g", "BD", 900, ["Canesten"]),
  d("albendazole", "Albendazole", "P02CA03", "400 mg", "tablet", "oral", "tablet", "Single dose", 300, ["Zentel"]),
  d("ivermectin", "Ivermectin", "P02CF01", "3 mg", "tablet", "oral", "tablet", "Single dose", 200),
  // Pain and inflammation
  d("pcm-500", "Paracetamol", "N02BE01", "500 mg", "tablet", "oral", "tablet", "TDS", 50, ["Panadol", "Emzor"], { reorderLevel: 500 }),
  d("pcm-syrup", "Paracetamol", "N02BE01", "120 mg/5 mL", "syrup", "oral", "bottle 60 mL", "TDS", 700, ["Calpol"]),
  d("ibuprofen", "Ibuprofen", "M01AE01", "400 mg", "tablet", "oral", "tablet", "TDS after food", 60, ["Brufen"], { reorderLevel: 300 }),
  d("diclofenac", "Diclofenac", "M01AB05", "50 mg", "tablet", "oral", "tablet", "BD after food", 60, ["Voltaren", "Cataflam"]),
  d("diclofenac-inj", "Diclofenac", "M01AB05", "75 mg/3 mL", "injection", "IM", "ampoule", "Stat", 400),
  d("tramadol", "Tramadol", "N02AX02", "50 mg", "capsule", "oral", "capsule", "8 hourly", 150, [], { controlled: true }),
  d("pentazocine", "Pentazocine", "N02AD01", "30 mg/mL", "injection", "IM", "ampoule", "6 hourly", 500, ["Fortwin"], { controlled: true, reorderLevel: 30 }),
  d("morphine", "Morphine", "N02AA01", "10 mg/mL", "injection", "IV", "ampoule", "4 hourly as needed", 1500, [], { controlled: true, reorderLevel: 20 }),
  d("aspirin", "Acetylsalicylic acid", "B01AC06", "75 mg", "tablet", "oral", "tablet", "Daily", 30, ["Aspirin low dose"]),
  // Diabetes
  d("metformin", "Metformin", "A10BA02", "500 mg", "tablet", "oral", "tablet", "BD with meals", 60, ["Glucophage"], { reorderLevel: 400 }),
  d("glibenclamide", "Glibenclamide", "A10BB01", "5 mg", "tablet", "oral", "tablet", "Daily with breakfast", 40, ["Daonil"]),
  d("insulin-soluble", "Insulin (human, soluble)", "A10AB01", "100 IU/mL", "injection", "SC", "vial 10 mL", "As directed", 6500, ["Actrapid"], { reorderLevel: 20 }),
  d("insulin-nph", "Insulin (human, isophane)", "A10AC01", "100 IU/mL", "injection", "SC", "vial 10 mL", "BD", 6500, ["Insulatard"], { reorderLevel: 20 }),
  // Heart and blood pressure
  d("amlodipine", "Amlodipine", "C08CA01", "5 mg", "tablet", "oral", "tablet", "Daily", 50, ["Norvasc"], { reorderLevel: 400 }),
  d("nifedipine", "Nifedipine", "C08CA05", "20 mg (retard)", "tablet", "oral", "tablet", "BD", 60, ["Adalat retard"]),
  d("lisinopril", "Lisinopril", "C09AA03", "10 mg", "tablet", "oral", "tablet", "Daily", 70, ["Zestril"]),
  d("losartan", "Losartan", "C09CA01", "50 mg", "tablet", "oral", "tablet", "Daily", 120, ["Cozaar"]),
  d("hctz", "Hydrochlorothiazide", "C03AA03", "25 mg", "tablet", "oral", "tablet", "Daily", 40),
  d("methyldopa", "Methyldopa", "C02AB01", "250 mg", "tablet", "oral", "tablet", "TDS", 60, ["Aldomet"]),
  d("atenolol", "Atenolol", "C07AB03", "50 mg", "tablet", "oral", "tablet", "Daily", 50, ["Tenormin"]),
  d("furosemide", "Furosemide", "C03CA01", "40 mg", "tablet", "oral", "tablet", "Daily in the morning", 40, ["Lasix"]),
  d("atorvastatin", "Atorvastatin", "C10AA05", "20 mg", "tablet", "oral", "tablet", "At night", 150, ["Lipitor"]),
  d("enoxaparin", "Enoxaparin", "B01AB05", "40 mg/0.4 mL", "injection", "SC", "prefilled syringe", "Daily", 5500, ["Clexane"], { reorderLevel: 20 }),
  // Gut
  d("omeprazole", "Omeprazole", "A02BC01", "20 mg", "capsule", "oral", "capsule", "Daily before breakfast", 80, ["Losec"], { reorderLevel: 300 }),
  d("antacid", "Aluminium hydroxide + magnesium hydroxide", "A02AD01", "200 mg/200 mg per 5 mL", "suspension", "oral", "bottle 200 mL", "TDS after meals", 1200, ["Gestid"]),
  d("metoclopramide", "Metoclopramide", "A03FA01", "10 mg", "tablet", "oral", "tablet", "TDS", 40, ["Plasil"]),
  d("buscopan", "Hyoscine butylbromide", "A03BB01", "10 mg", "tablet", "oral", "tablet", "TDS", 100, ["Buscopan"]),
  d("ors", "Oral rehydration salts", "A07CA", "20.5 g", "sachet", "oral", "sachet", "After each loose stool", 150, [], { reorderLevel: 200 }),
  d("zinc", "Zinc sulfate", "A12CB01", "20 mg", "tablet", "oral", "tablet", "Daily for 10 days", 50),
  d("loperamide", "Loperamide", "A07DA03", "2 mg", "capsule", "oral", "capsule", "After each loose stool, max 8 a day", 50, ["Imodium"]),
  // Blood and vitamins
  d("ferrous", "Ferrous sulfate", "B03AA07", "200 mg", "tablet", "oral", "tablet", "Daily", 20, [], { reorderLevel: 500 }),
  d("folic", "Folic acid", "B03BB01", "5 mg", "tablet", "oral", "tablet", "Daily", 15, [], { reorderLevel: 500 }),
  d("vitb", "Vitamin B complex", "A11EA", "Standard", "tablet", "oral", "tablet", "Daily", 15),
  // Respiratory and allergy
  d("salbutamol", "Salbutamol", "R03AC02", "100 mcg/dose", "inhaler", "inhaled", "inhaler", "2 puffs as needed", 3500, ["Ventolin"], { reorderLevel: 30 }),
  d("prednisolone", "Prednisolone", "H02AB06", "5 mg", "tablet", "oral", "tablet", "Daily", 30),
  d("hydrocortisone", "Hydrocortisone", "H02AB09", "100 mg", "injection", "IV", "vial", "6 hourly", 1500),
  d("dexamethasone", "Dexamethasone", "H02AB02", "4 mg/mL", "injection", "IV", "ampoule", "Stat", 400),
  d("chlorphenamine", "Chlorphenamine", "R06AB04", "4 mg", "tablet", "oral", "tablet", "TDS", 20, ["Piriton"]),
  d("loratadine", "Loratadine", "R06AX13", "10 mg", "tablet", "oral", "tablet", "Daily", 80, ["Clarityn"]),
  d("cetirizine", "Cetirizine", "R06AE07", "10 mg", "tablet", "oral", "tablet", "Daily", 70, ["Zyrtec"]),
  // Obstetrics
  d("oxytocin", "Oxytocin", "H01BB02", "10 IU/mL", "injection", "IM", "ampoule", "Stat", 600, ["Syntocinon"], { reorderLevel: 50 }),
  d("misoprostol", "Misoprostol", "G02AD06", "200 mcg", "tablet", "oral", "tablet", "As directed", 400, ["Cytotec"]),
  d("mgso4", "Magnesium sulfate", "B05XA05", "50% (5 g/10 mL)", "injection", "IM", "ampoule", "As per Pritchard regimen", 900, [], { reorderLevel: 30 }),
  // Neurology and anaesthesia
  d("carbamazepine", "Carbamazepine", "N03AF01", "200 mg", "tablet", "oral", "tablet", "BD", 80, ["Tegretol"]),
  d("diazepam", "Diazepam", "N05BA01", "10 mg/2 mL", "injection", "IV", "ampoule", "Stat", 400, ["Valium"], { controlled: true, reorderLevel: 20 }),
  d("lidocaine", "Lidocaine", "N01BB02", "2%", "injection", "SC", "vial 20 mL", "As needed", 900, ["Xylocaine"]),
  // HIV (supplied free through the national programme, so price is zero)
  d("tld", "Tenofovir disoproxil + lamivudine + dolutegravir", "J05AR27", "300 mg/300 mg/50 mg", "tablet", "oral", "bottle of 30", "Daily", 0, ["TLD"], { reorderLevel: 30 }),
  // Fluids
  d("ns", "Sodium chloride", "B05BB01", "0.9% 500 mL", "infusion", "IV", "bag", "As prescribed", 900, ["Normal saline"], { reorderLevel: 100 }),
  d("ringers", "Ringer's lactate", "B05BB01", "500 mL", "infusion", "IV", "bag", "As prescribed", 1000, ["Hartmann's"], { reorderLevel: 100 }),
  d("dextrose", "Glucose", "B05BA03", "5% 500 mL", "infusion", "IV", "bag", "As prescribed", 900, ["Dextrose 5%"], { reorderLevel: 100 }),
  // Eye
  d("chloramphenicol-eye", "Chloramphenicol", "S01AA01", "0.5%", "drops", "ophthalmic", "bottle 10 mL", "6 hourly", 800),
];

/**
 * Injections patients come back to the clinic for, on a schedule. Kept in their
 * own list so their stock can be seeded without random numbers, leaving the
 * rest of the demo data unchanged.
 */
export const COURSE_DRUGS: Drug[] = [
  d("epoetin", "Epoetin alfa", "B03XA01", "4000 IU/0.4 mL", "injection", "SC", "prefilled syringe", "Weekly", 9500, ["Eprex"], { reorderLevel: 20 }),
  d("medroxyprogesterone", "Medroxyprogesterone acetate", "G03AC06", "150 mg/mL", "injection", "IM", "vial", "Every 12 weeks", 1200, ["Depo-Provera"], { reorderLevel: 30 }),
  d("benzathine-penicillin", "Benzathine benzylpenicillin", "J01CE08", "2.4 MU", "injection", "IM", "vial", "Every 4 weeks", 1800, ["Penadur"], { reorderLevel: 30 }),
  d("hydroxocobalamin", "Hydroxocobalamin", "B03BA03", "1 mg/mL", "injection", "IM", "ampoule", "Every 3 months", 600, ["Vitamin B12"], { reorderLevel: 30 }),
];

export const DRUGS: Drug[] = [...MAIN_DRUGS, ...COURSE_DRUGS];

export function findDrug(id: string): Drug | undefined {
  return DRUGS.find((drug) => drug.id === id);
}

export function drugCoding(drug: Drug): Coding {
  return { system: "ATC", code: drug.atcCode, display: `${drug.genericName} ${drug.strength}` };
}

/** "Amoxicillin 500 mg capsule" */
export function drugLabel(drug: Drug): string {
  return `${drug.genericName} ${drug.strength} ${drug.form}`;
}

/** Search generic and brand names. */
export function searchDrugs(query: string, limit = 10): Drug[] {
  const q = query.trim().toLowerCase();
  if (!q) return DRUGS.slice(0, limit);
  return DRUGS.filter(
    (drug) =>
      drug.genericName.toLowerCase().includes(q) ||
      drug.brandNames.some((brand) => brand.toLowerCase().includes(q)) ||
      drug.atcCode.toLowerCase().startsWith(q),
  ).slice(0, limit);
}

/**
 * Drug-class groups for allergy checks. An allergy stored with atcCode "J01C"
 * (penicillins) matches every drug whose ATC code starts with "J01C".
 */
export const ALLERGY_CLASSES: { label: string; atcPrefix: string }[] = [
  { label: "Penicillins", atcPrefix: "J01C" },
  { label: "Cephalosporins", atcPrefix: "J01D" },
  { label: "Sulfonamides (sulfa drugs)", atcPrefix: "J01E" },
  { label: "Fluoroquinolones", atcPrefix: "J01M" },
  { label: "NSAIDs", atcPrefix: "M01A" },
  { label: "Aspirin", atcPrefix: "B01AC06" },
  { label: "Opioids", atcPrefix: "N02A" },
];
