/**
 * Procedures (CPT-style codes) and imaging studies for the demo.
 * Imaging modality codes follow DICOM (CR = X-ray, US = ultrasound, CT, MR, MG = mammography).
 */
import type { Coding, ImagingTest, ProcedureDef } from "@/lib/types";
import { nairaToKobo } from "@/lib/utils/money";

export const PROCEDURES: ProcedureDef[] = [
  { id: "proc-appendicectomy", code: "44950", system: "CPT", name: "Appendicectomy (open)", category: "major", departmentCode: "surg", priceKobo: nairaToKobo(450000), durationMinutes: 90 },
  { id: "proc-lap-chole", code: "47562", system: "CPT", name: "Laparoscopic cholecystectomy", category: "major", departmentCode: "surg", priceKobo: nairaToKobo(850000), durationMinutes: 120 },
  { id: "proc-hernia", code: "49505", system: "CPT", name: "Inguinal hernia repair", category: "major", departmentCode: "surg", priceKobo: nairaToKobo(350000), durationMinutes: 75 },
  { id: "proc-cs", code: "59510", system: "CPT", name: "Caesarean section", category: "obstetric", departmentCode: "obg", priceKobo: nairaToKobo(650000), durationMinutes: 60 },
  { id: "proc-svd", code: "59400", system: "CPT", name: "Spontaneous vaginal delivery", category: "obstetric", departmentCode: "obg", priceKobo: nairaToKobo(150000), durationMinutes: 60 },
  { id: "proc-myomectomy", code: "58140", system: "CPT", name: "Myomectomy (abdominal)", category: "major", departmentCode: "obg", priceKobo: nairaToKobo(900000), durationMinutes: 150 },
  { id: "proc-turp", code: "52601", system: "CPT", name: "Transurethral resection of prostate (TURP)", category: "major", departmentCode: "surg", priceKobo: nairaToKobo(1200000), durationMinutes: 90 },
  { id: "proc-i-and-d", code: "10060", system: "CPT", name: "Incision and drainage of abscess", category: "minor", departmentCode: "surg", priceKobo: nairaToKobo(35000), durationMinutes: 20 },
  { id: "proc-suturing", code: "12002", system: "CPT", name: "Simple repair of wound (2.6 to 7.5 cm)", category: "minor", departmentCode: "surg", priceKobo: nairaToKobo(20000), durationMinutes: 20 },
  { id: "proc-circumcision", code: "54150", system: "CPT", name: "Circumcision", category: "minor", departmentCode: "surg", priceKobo: nairaToKobo(40000), durationMinutes: 30 },
  { id: "proc-ecg", code: "93000", system: "CPT", name: "Electrocardiogram (12-lead) with report", category: "diagnostic", departmentCode: "med", priceKobo: nairaToKobo(10000), durationMinutes: 15 },
  { id: "proc-endoscopy", code: "43239", system: "CPT", name: "Upper GI endoscopy with biopsy", category: "diagnostic", departmentCode: "med", priceKobo: nairaToKobo(180000), durationMinutes: 30 },
];

export const IMAGING_TESTS: ImagingTest[] = [
  { id: "img-cxr", code: "71046", name: "Chest X-ray (2 views)", modality: "CR", priceKobo: nairaToKobo(15000) },
  { id: "img-xr-limb", code: "73090", name: "X-ray forearm (2 views)", modality: "CR", priceKobo: nairaToKobo(12000) },
  { id: "img-us-abd", code: "76700", name: "Ultrasound abdomen, complete", modality: "US", priceKobo: nairaToKobo(20000) },
  { id: "img-us-pelvis", code: "76856", name: "Ultrasound pelvis", modality: "US", priceKobo: nairaToKobo(15000) },
  { id: "img-us-obs", code: "76805", name: "Obstetric ultrasound (after first trimester)", modality: "US", priceKobo: nairaToKobo(15000) },
  { id: "img-ct-head", code: "70450", name: "CT head without contrast", modality: "CT", priceKobo: nairaToKobo(120000) },
  { id: "img-ct-abd", code: "74177", name: "CT abdomen and pelvis with contrast", modality: "CT", priceKobo: nairaToKobo(220000) },
  { id: "img-mri-lspine", code: "72148", name: "MRI lumbar spine without contrast", modality: "MR", priceKobo: nairaToKobo(250000) },
  { id: "img-mammo", code: "77067", name: "Screening mammography, both breasts", modality: "MG", priceKobo: nairaToKobo(35000) },
];

/** Consultation and other service fees that appear on invoices. */
export const SERVICE_FEES = [
  { code: "REG-NEW", name: "New patient registration and card", category: "registration" as const, naira: 3000 },
  { code: "CONS-GP", name: "General outpatient consultation", category: "consultation" as const, naira: 7500 },
  { code: "CONS-SPEC", name: "Specialist consultation", category: "consultation" as const, naira: 15000 },
  { code: "CONS-FU", name: "Follow-up consultation", category: "consultation" as const, naira: 5000 },
  { code: "CONS-EMER", name: "Emergency consultation", category: "consultation" as const, naira: 12000 },
  { code: "NURS-DRESS", name: "Wound dressing", category: "procedure" as const, naira: 3000 },
  { code: "AMB-BLS", name: "Ambulance, basic life support", category: "ambulance" as const, naira: 25000 },
  { code: "AMB-ALS", name: "Ambulance, advanced life support (paramedic crew)", category: "ambulance" as const, naira: 45000 },
  { code: "MORT-DAY", name: "Mortuary storage, per day", category: "mortuary" as const, naira: 5000 },
  { code: "MORT-EMB", name: "Embalming", category: "mortuary" as const, naira: 40000 },
  { code: "NURS-INJ", name: "Injection given at the clinic", category: "procedure" as const, naira: 1000 },
  // Blood bank: one charge per unit issued, which includes grouping, screening and the crossmatch
  { code: "BLOOD-WB", name: "Whole blood, per unit (screened and crossmatched)", category: "blood" as const, naira: 25000 },
  { code: "BLOOD-PRC", name: "Packed red cells, per unit (screened and crossmatched)", category: "blood" as const, naira: 30000 },
  { code: "BLOOD-PLT", name: "Platelets, per unit", category: "blood" as const, naira: 20000 },
  { code: "BLOOD-FFP", name: "Fresh frozen plasma, per unit", category: "blood" as const, naira: 18000 },
  { code: "BLOOD-CRYO", name: "Cryoprecipitate, per unit", category: "blood" as const, naira: 15000 },
];

export function findProcedure(id: string): ProcedureDef | undefined {
  return PROCEDURES.find((p) => p.id === id);
}

export function findImagingTest(id: string): ImagingTest | undefined {
  return IMAGING_TESTS.find((t) => t.id === id);
}

export function procedureCoding(procedure: ProcedureDef): Coding {
  return { system: procedure.system, code: procedure.code, display: procedure.name };
}

export function imagingCoding(test: ImagingTest): Coding {
  return { system: "CPT", code: test.code, display: test.name };
}
