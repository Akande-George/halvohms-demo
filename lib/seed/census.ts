/**
 * The ward census: patients already in bed when the demo opens.
 *
 * The story admissions only fill a handful of beds, which makes the ward
 * screens look empty. Here we fill each ward to a realistic level (about
 * two thirds full; the ICU and private suites less) with ordinary admissions
 * that suit the ward: children on the children's ward, mothers on maternity,
 * men and women on their own medical wards.
 */
import type { Encounter, Gender, ID } from "@/lib/types";
import type { VitalSignKey } from "@/lib/codes/loinc";
import { addMinutesIso, shiftAt } from "@/lib/utils/time";
import { daysAgo, clock, type SeedContext } from "./context";
import { addCondition, addEncounter, addNursingNote, addVitals, admit, chargeBedDays, staffFor } from "./clinical-helpers";
import { FAC, wardId } from "./organisation";
import { addGeneratedPatient, type PlanLimits } from "./patients";
import { chartWardMedicines, type WardMed } from "./ward-medicines";

/** One reason someone might be on a given kind of ward. */
interface Admission {
  reason: string;
  icd: string;
  vitals: Partial<Record<VitalSignKey, number>>;
  note: string;
  /** Usual ward medicines, put on the drug chart */
  meds: WardMed[];
}

const MEDICAL: Admission[] = [
  { reason: "Severe malaria with vomiting", icd: "B50.9", vitals: { temperature: 39.2, heartRate: 108, systolic: 104, diastolic: 66 }, note: "On IV artesunate. Tolerating sips of fluid. Temperature coming down.", meds: [{ drug: "drug-artesunate-inj", dose: "2.4 mg/kg", every: 24, days: 3 }, { drug: "drug-pcm-500", dose: "1 g", every: 8, days: 3 }] },
  { reason: "Breathlessness and leg swelling", icd: "I50.9", vitals: { heartRate: 104, respiratoryRate: 26, spo2: 92, systolic: 150, diastolic: 94 }, note: "Propped up in bed, on oxygen 2 L/min. Fluid chart and daily weight started.", meds: [{ drug: "drug-furosemide", dose: "40 mg", every: 24, days: 7 }, { drug: "drug-lisinopril", dose: "10 mg", every: 24, days: 7 }, { drug: "drug-enoxaparin", dose: "40 mg", every: 24, days: 5 }] },
  { reason: "Cough with fever and chest pain", icd: "J18.9", vitals: { temperature: 38.6, respiratoryRate: 26, spo2: 93 }, note: "IV antibiotics given on time. Chest physiotherapy done this morning.", meds: [{ drug: "drug-ceftriaxone", dose: "1 g", every: 24, days: 5 }, { drug: "drug-azithro", dose: "500 mg", every: 24, days: 3 }, { drug: "drug-pcm-500", dose: "1 g", every: 8, days: 3 }] },
  { reason: "High blood sugar, weakness", icd: "E11.9", vitals: { heartRate: 96, systolic: 138, diastolic: 84 }, note: "Blood glucose checked 4-hourly, insulin sliding scale in progress.", meds: [{ drug: "drug-insulin-nph", dose: "10 IU", every: 12, days: 7, packs: 1 }, { drug: "drug-metformin", dose: "500 mg", every: 12, days: 7 }] },
  { reason: "Fever and abdominal pain for a week", icd: "A01.0", vitals: { temperature: 38.9, heartRate: 98 }, note: "Tolerating soft diet. Stool and urine charts kept.", meds: [{ drug: "drug-ceftriaxone", dose: "2 g", every: 24, days: 7 }, { drug: "drug-pcm-500", dose: "1 g", every: 8, days: 3 }] },
  { reason: "Very high blood pressure with headache", icd: "I10", vitals: { systolic: 196, diastolic: 118, heartRate: 88 }, note: "BP checked hourly, now 168/102. Headache easing.", meds: [{ drug: "drug-amlodipine", dose: "10 mg", every: 24, days: 7 }, { drug: "drug-lisinopril", dose: "10 mg", every: 24, days: 7 }] },
  { reason: "Reduced urine and body swelling", icd: "N18.9", vitals: { systolic: 164, diastolic: 98, heartRate: 90 }, note: "Strict input and output chart. Renal team review requested.", meds: [{ drug: "drug-furosemide", dose: "80 mg", every: 12, days: 5 }, { drug: "drug-amlodipine", dose: "10 mg", every: 24, days: 7 }] },
  { reason: "Spreading painful leg swelling", icd: "L03.9", vitals: { temperature: 38.1, heartRate: 94 }, note: "Leg elevated, margin of redness marked. IV antibiotics continued.", meds: [{ drug: "drug-ceftriaxone", dose: "1 g", every: 24, days: 5 }, { drug: "drug-metro-iv", dose: "500 mg", every: 8, days: 5 }, { drug: "drug-pcm-500", dose: "1 g", every: 8, days: 3 }] },
];

const SURGICAL: Admission[] = [
  { reason: "Right lower abdominal pain", icd: "K35.8", vitals: { temperature: 37.9, heartRate: 98 }, note: "Day 1 after appendicectomy. Wound clean and dry, mobilising.", meds: [{ drug: "drug-ceftriaxone", dose: "1 g", every: 24, days: 3 }, { drug: "drug-metro-iv", dose: "500 mg", every: 8, days: 3 }, { drug: "drug-tramadol", dose: "50 mg", every: 8, days: 3 }] },
  { reason: "Pain in the upper right abdomen after meals", icd: "K80.2", vitals: { heartRate: 84, systolic: 128, diastolic: 80 }, note: "Awaiting cholecystectomy. Nil by mouth from midnight.", meds: [{ drug: "drug-buscopan", dose: "20 mg", every: 8, days: 3 }, { drug: "drug-omeprazole", dose: "20 mg", every: 24, days: 5 }] },
  { reason: "Painful swollen leg with fever", icd: "L03.9", vitals: { temperature: 38.2, heartRate: 96 }, note: "Wound dressed, drainage reduced. Pain controlled.", meds: [{ drug: "drug-ceftriaxone", dose: "1 g", every: 24, days: 5 }, { drug: "drug-metro-iv", dose: "500 mg", every: 8, days: 5 }] },
];

const MATERNITY: Admission[] = [
  { reason: "In labour", icd: "O80.9", vitals: { heartRate: 88, systolic: 118, diastolic: 76 }, note: "Delivered this morning. Mother and baby well, breastfeeding established.", meds: [{ drug: "drug-pcm-500", dose: "1 g", every: 8, days: 2 }, { drug: "drug-ferrous", dose: "200 mg", every: 24, days: 7 }] },
  { reason: "High blood pressure in pregnancy", icd: "O14.9", vitals: { systolic: 158, diastolic: 104, heartRate: 92 }, note: "On magnesium sulfate. Reflexes and urine output checked hourly.", meds: [{ drug: "drug-methyldopa", dose: "500 mg", every: 8, days: 7 }, { drug: "drug-nifedipine", dose: "20 mg", every: 12, days: 7 }] },
  { reason: "Post-operative care after caesarean section", icd: "O82.9", vitals: { temperature: 37.4, heartRate: 90 }, note: "Day 2 post caesarean section. Catheter removed, passing urine.", meds: [{ drug: "drug-ceftriaxone", dose: "1 g", every: 24, days: 3 }, { drug: "drug-metro-iv", dose: "500 mg", every: 8, days: 3 }, { drug: "drug-tramadol", dose: "50 mg", every: 8, days: 3 }] },
];

const CHILDREN: Admission[] = [
  { reason: "Fever and convulsions", icd: "B50.9", vitals: { temperature: 39.6, heartRate: 140, respiratoryRate: 34 }, note: "No further fits overnight. Feeding with support. Mother at the bedside.", meds: [{ drug: "drug-artesunate-inj", dose: "3 mg/kg", every: 24, days: 3 }, { drug: "drug-pcm-syrup", dose: "10 mL", every: 6, days: 3, packs: 2 }] },
  { reason: "Vomiting and watery stools", icd: "A09", vitals: { temperature: 37.8, heartRate: 132 }, note: "IV fluids running. Passing urine. Oral rehydration started.", meds: [{ drug: "drug-zinc", dose: "20 mg", every: 24, days: 10 }, { drug: "drug-pcm-syrup", dose: "5 mL", every: 8, days: 2, packs: 1 }] },
  { reason: "Severe pains in the bones", icd: "D57.0", vitals: { temperature: 37.6, heartRate: 118 }, note: "Pain score down from 8 to 4. Fluids and analgesia continued.", meds: [{ drug: "drug-pcm-syrup", dose: "10 mL", every: 6, days: 3, packs: 2 }, { drug: "drug-folic", dose: "5 mg", every: 24, days: 7 }] },
  { reason: "Fast breathing and cough", icd: "J18.9", vitals: { temperature: 38.4, respiratoryRate: 46, spo2: 93 }, note: "On nasal oxygen. Breathing less laboured this morning.", meds: [{ drug: "drug-ceftriaxone", dose: "50 mg/kg", every: 24, days: 5 }, { drug: "drug-pcm-syrup", dose: "10 mL", every: 6, days: 3, packs: 2 }] },
];

const CRITICAL: Admission[] = [
  { reason: "Collapsed at home, very low blood pressure", icd: "I50.9", vitals: { heartRate: 124, systolic: 86, diastolic: 52, spo2: 89 }, note: "On inotropes and high-flow oxygen. Hourly observations. Family updated.", meds: [{ drug: "drug-hydrocortisone", dose: "100 mg", every: 6, days: 3 }, { drug: "drug-enoxaparin", dose: "40 mg", every: 24, days: 5 }] },
  { reason: "Severe malaria, drowsy", icd: "B50.9", vitals: { temperature: 39.8, heartRate: 128, systolic: 92, diastolic: 58 }, note: "GCS improving (11 to 13). IV artesunate continued. Blood glucose stable.", meds: [{ drug: "drug-artesunate-inj", dose: "2.4 mg/kg", every: 24, days: 3 }, { drug: "drug-pcm-500", dose: "1 g", every: 8, days: 3 }] },
];

const OBSERVATION: Admission[] = [
  { reason: "Fever and weakness", icd: "B54", vitals: { temperature: 38.8, heartRate: 102 }, note: "Under observation. Given antimalarial and fluids. Review by doctor at 4 pm.", meds: [{ drug: "drug-al", dose: "4 tablets", every: 12, days: 3 }, { drug: "drug-pcm-500", dose: "1 g", every: 8, days: 2 }] },
  { reason: "Vomiting and diarrhoea", icd: "A09", vitals: { temperature: 37.6, heartRate: 104 }, note: "Oral rehydration going well. Plan to discharge this evening if stable.", meds: [{ drug: "drug-metoclopramide", dose: "10 mg", every: 8, days: 2 }] },
];

/** Ward plan: how many beds to fill, who goes there, and why. */
interface WardFill {
  facilityId: ID;
  code: string;
  department: string;
  target: number;
  pool: Admission[];
  limits: () => PlanLimits;
}

export function seedWardCensus(ctx: SeedContext): void {
  const { rng } = ctx;
  const either = (): Gender => (rng.chance(0.5) ? "female" : "male");
  const plans: WardFill[] = [
    { facilityId: FAC.ILR, code: "mmw", department: "med", target: 6, pool: MEDICAL, limits: () => ({ gender: "male", ageBand: "adult" }) },
    { facilityId: FAC.ILR, code: "fmw", department: "med", target: 6, pool: MEDICAL, limits: () => ({ gender: "female", ageBand: "adult" }) },
    { facilityId: FAC.ILR, code: "sw", department: "surg", target: 5, pool: SURGICAL, limits: () => ({ gender: either(), ageBand: "adult" }) },
    { facilityId: FAC.ILR, code: "mat", department: "obg", target: 4, pool: MATERNITY, limits: () => ({ gender: "female", ageBand: "childbearing" }) },
    { facilityId: FAC.ILR, code: "paed", department: "paed", target: 4, pool: CHILDREN, limits: () => ({ gender: either(), ageBand: "child" }) },
    { facilityId: FAC.ILR, code: "icu", department: "med", target: 2, pool: CRITICAL, limits: () => ({ gender: either(), ageBand: "adult" }) },
    { facilityId: FAC.ILR, code: "pvt", department: "med", target: 2, pool: MEDICAL, limits: () => ({ gender: either(), ageBand: "adult" }) },
    { facilityId: FAC.LAG, code: "gw", department: "med", target: 6, pool: MEDICAL, limits: () => ({ gender: either(), ageBand: "adult" }) },
    { facilityId: FAC.LAG, code: "mat", department: "obg", target: 3, pool: MATERNITY, limits: () => ({ gender: "female", ageBand: "childbearing" }) },
    { facilityId: FAC.LAG, code: "pvt", department: "med", target: 2, pool: MEDICAL, limits: () => ({ gender: either(), ageBand: "adult" }) },
    { facilityId: FAC.OFA, code: "obs", department: "gopd", target: 2, pool: OBSERVATION, limits: () => ({ gender: either() }) },
  ];

  // How many admissions each list has handed out so far
  const poolTurns = new Map<Admission[], number>();
  for (const plan of plans) {
    const ward = wardId(plan.facilityId, plan.code);
    // Count beds the story admissions already took
    const occupied = ctx.db.beds.filter((b) => b.wardId === ward && b.bedStatus === "occupied").length;
    const free = ctx.db.beds.filter((b) => b.wardId === ward && b.bedStatus === "available").length;
    const toFill = Math.min(free, Math.max(0, plan.target - occupied));
    const doctor = staffFor(ctx, plan.facilityId, "doctor");
    const nurse = staffFor(ctx, plan.facilityId, "nurse");

    for (let i = 0; i < toFill; i++) {
      const patient = addGeneratedPatient(ctx, { ...plan.limits(), home: plan.facilityId });
      // Wards sharing a list take its admissions in turn until each kind has appeared once
      // (diets, handovers and checks rely on that), then the rest are random.
      // Still call rng.pick so the other random data is unchanged.
      const randomStory = rng.pick(plan.pool);
      const used = poolTurns.get(plan.pool) ?? 0;
      poolTurns.set(plan.pool, used + 1);
      const story = used < plan.pool.length ? plan.pool[used] : randomStory;
      // Short stays on observation; up to 6 days on the main wards
      const daysIn = plan.code === "obs" ? 0 : rng.int(0, 6);
      const start = daysAgo(ctx, daysIn, clock(rng.int(7, 20), rng.pick([0, 15, 30, 45])));
      let encounter: Encounter = addEncounter(ctx, {
        patientId: patient.id,
        facilityId: plan.facilityId,
        practitionerId: doctor.id,
        department: plan.department,
        cls: "EMER",
        status: "in-progress",
        start,
        reason: story.reason,
        fee: "CONS-EMER",
      });
      addVitals(ctx, encounter, story.vitals, addMinutesIso(start, 10), nurse.id);
      addCondition(ctx, encounter, story.icd);
      encounter = admit(ctx, encounter, plan.code, addMinutesIso(start, 75), story.reason);
      chargeBedDays(ctx, encounter, daysIn + 1);
      // Written about an hour ago (real clock, not story time) so the shift label matches the time
      const noteAt = new Date(Math.max(ctx.now.getTime() - 60 * 60_000, Date.parse(encounter.hospitalisation!.admittedAt) + 30 * 60_000));
      addNursingNote(ctx, encounter, story.note, noteAt.toISOString(), shiftAt(noteAt), nurse.id);
      chartWardMedicines(ctx, encounter, story.meds, nurse.id);
    }
  }
}
