/**
 * Clinical activity for the generated patients:
 *  - past visits (finished encounters with vitals, diagnoses, results, dispensed drugs)
 *  - today's clinics at all three facilities, at every step of the patient flow
 *  - a few extra admissions and two past deliveries for the inpatient and claims screens
 * Then settles past invoices (most paid, some part-paid, some unpaid).
 */
import type { Encounter, ID, Patient, Practitioner } from "@/lib/types";
import type { VitalSignKey } from "@/lib/codes/loinc";
import { findDrug } from "@/lib/codes/atc";
import { addMinutesIso, ageInYears } from "@/lib/utils/time";
import { daysAgo, nextId, stamp, clock, type SeedContext } from "./context";
import { seedCharge, seedPayment, priceOf } from "./charges";
import {
  addAppointment,
  addCondition,
  addEncounter,
  addImagingOrder,
  addLabOrder,
  addNursingNote,
  addPrescription,
  addVitals,
  admit,
  chargeBedDays,
  patchEncounter,
  staffFor,
  staffList,
  type LabValue,
} from "./clinical-helpers";
import { FAC } from "./organisation";
import { STORY } from "./patients";
import { seedStories } from "./stories";
import { seedWardCensus } from "./census";

interface Scenario {
  reason: string;
  icd: string;
  department: "gopd" | "med" | "obg";
  subjective: string;
  objective: string;
  assessment: string;
  plan: string;
  vitals: Partial<Record<VitalSignKey, number>>;
  labs: [loinc: string, value?: LabValue][];
  drugs: [drugId: string, quantity: number, frequency?: string][];
  femaleOnly?: boolean;
  adultOnly?: boolean;
}

const SCENARIOS: Scenario[] = [
  {
    reason: "Fever and headache for 3 days", icd: "B50.9", department: "gopd",
    subjective: "Fever, headache and body pains for 3 days.", objective: "Febrile, mildly pale.", assessment: "Uncomplicated malaria.",
    plan: "Artemether-lumefantrine and paracetamol. Return if not better in 3 days.",
    vitals: { temperature: 38.6, heartRate: 98, systolic: 118, diastolic: 76 },
    labs: [["32700-7", "Seen +"], ["718-7", [11.5, 14]]],
    drugs: [["drug-al", 1, "BD for 3 days"], ["drug-pcm-500", 18, "TDS"]],
  },
  {
    reason: "Cough and catarrh for 5 days", icd: "J06.9", department: "gopd",
    subjective: "Cough, sore throat and catarrh for 5 days.", objective: "Inflamed throat, chest clear.", assessment: "Acute upper respiratory infection.",
    plan: "Amoxicillin, paracetamol and an antihistamine. Warm fluids.",
    vitals: { temperature: 37.8, heartRate: 88, respiratoryRate: 18, spo2: 98 },
    labs: [],
    drugs: [["drug-amox-500", 15, "TDS"], ["drug-pcm-500", 15, "TDS"], ["drug-loratadine", 5, "Daily"]],
  },
  {
    reason: "Burning urination", icd: "N39.0", department: "gopd", adultOnly: true,
    subjective: "Burning urination and frequency for 3 days.", objective: "Suprapubic tenderness.", assessment: "Urinary tract infection.",
    plan: "Nitrofurantoin for 5 days. Increase fluid intake.",
    vitals: { temperature: 37.4, heartRate: 84 },
    labs: [["5804-0", "Trace"], ["5803-2", 6.5]],
    drugs: [["drug-nitrofurantoin", 10, "BD for 5 days"]],
  },
  {
    reason: "Blood pressure check", icd: "I10", department: "med", adultOnly: true,
    subjective: "Referred from a pharmacy after a high BP reading. Occasional headaches.", objective: "BP raised on two readings.", assessment: "Essential hypertension.",
    plan: "Start amlodipine. Lifestyle advice. Kidney function tests.",
    vitals: { systolic: 158, diastolic: 98, heartRate: 82, weight: 84 },
    labs: [["2160-0", [0.8, 1.2]], ["2823-3", [3.8, 4.8]], ["2951-2", [136, 142]]],
    drugs: [["drug-amlodipine", 30, "Daily"]],
  },
  {
    reason: "Diabetes follow-up", icd: "E11.9", department: "med", adultOnly: true,
    subjective: "Known diabetic. Taking metformin. Thirsty at night.", objective: "No foot ulcers.", assessment: "Type 2 diabetes, suboptimal control.",
    plan: "Continue metformin, diet review, repeat HbA1c in 3 months.",
    vitals: { systolic: 134, diastolic: 84, heartRate: 80, weight: 88 },
    labs: [["1558-6", [130, 210]], ["4548-4", [7.0, 9.5]]],
    drugs: [["drug-metformin", 60, "BD with meals"]],
  },
  {
    reason: "Upper abdominal pain", icd: "K29.7", department: "gopd", adultOnly: true,
    subjective: "Burning upper abdominal pain, worse when hungry.", objective: "Epigastric tenderness.", assessment: "Gastritis.",
    plan: "Omeprazole for 2 weeks, antacid. Avoid NSAIDs and alcohol.",
    vitals: { systolic: 120, diastolic: 78, heartRate: 76 },
    labs: [],
    drugs: [["drug-omeprazole", 14, "Daily before breakfast"], ["drug-antacid", 1, "TDS after meals"]],
  },
  {
    reason: "Diarrhoea and vomiting", icd: "A09", department: "gopd",
    subjective: "Watery stool 6 times since yesterday, vomiting twice.", objective: "Mildly dehydrated.", assessment: "Acute gastroenteritis.",
    plan: "Oral rehydration salts, zinc, metronidazole.",
    vitals: { temperature: 37.6, heartRate: 102 },
    labs: [],
    drugs: [["drug-ors", 6, "After each loose stool"], ["drug-zinc", 10, "Daily"], ["drug-metro-tab", 15, "TDS"]],
  },
  {
    reason: "Fever and abdominal pain for a week", icd: "A01.0", department: "gopd", adultOnly: true,
    subjective: "Step-ladder fever for a week, abdominal discomfort, constipation.", objective: "Febrile, coated tongue.", assessment: "Typhoid fever.",
    plan: "Ciprofloxacin for 7 days. Safe drinking water.",
    vitals: { temperature: 38.9, heartRate: 92 },
    labs: [["6690-2", [3.2, 5]]],
    drugs: [["drug-cipro", 14, "BD"], ["drug-pcm-500", 18, "TDS"]],
  },
  {
    reason: "Lower back pain", icd: "M54.5", department: "gopd", adultOnly: true,
    subjective: "Back pain after lifting heavy loads.", objective: "Paraspinal tenderness, no neurological signs.", assessment: "Mechanical low back pain.",
    plan: "Diclofenac for 5 days, back care advice.",
    vitals: { systolic: 126, diastolic: 80 },
    labs: [],
    drugs: [["drug-diclofenac", 10, "BD after food"]],
  },
  {
    reason: "Antenatal booking visit", icd: "Z34.9", department: "obg", femaleOnly: true, adultOnly: true,
    subjective: "Missed period for 14 weeks. Mild morning sickness.", objective: "Uterus palpable, fetal heart heard.", assessment: "Normal pregnancy.",
    plan: "Routine antenatal tests, haematinics. Next visit in 4 weeks.",
    vitals: { systolic: 112, diastolic: 70, weight: 66 },
    labs: [["2106-3", "Positive"], ["718-7", [10.5, 12.5]], ["31201-7"], ["5196-1"]],
    drugs: [["drug-ferrous", 30, "Daily"], ["drug-folic", 30, "Daily"]],
  },
];

/** Drug swaps: children get syrups, allergic patients get a safe alternative. */
function adjustDrug(drugId: string, quantity: number, patient: Patient, isChild: boolean): [string, number] {
  if (isChild && drugId === "drug-amox-500") return ["drug-amox-susp", 1];
  if (isChild && drugId === "drug-pcm-500") return ["drug-pcm-syrup", 1];
  const drug = findDrug(drugId)!;
  const allergic = patient.allergies.some((a) => a.atcCode && drug.atcCode.startsWith(a.atcCode));
  if (!allergic) return [drugId, quantity];
  if (drug.atcCode.startsWith("J01C")) return ["drug-azithro", 3];
  if (drug.atcCode.startsWith("J01E")) return ["drug-nitrofurantoin", 10];
  if (drug.atcCode.startsWith("M01A")) return ["drug-pcm-500", 18];
  return [drugId, quantity];
}

function homeFacility(patient: Patient): ID {
  return patient.mrns[0].facilityId;
}

function clinicians(ctx: SeedContext, facilityId: ID): Practitioner[] {
  const doctors = staffList(ctx, facilityId, "doctor");
  return doctors.length > 0 ? doctors : staffList(ctx, facilityId, "specialist");
}

function pickScenario(ctx: SeedContext, patient: Patient): Scenario {
  const isChild = ageInYears(patient.birthDate, ctx.now) < 16;
  const options = SCENARIOS.filter(
    (s) => (!s.femaleOnly || patient.gender === "female") && (!s.adultOnly || !isChild) && !(s.femaleOnly && ageInYears(patient.birthDate, ctx.now) > 45),
  );
  return ctx.rng.pick(options);
}

/** One visit from a scenario. `finished` visits are fully done; others stop at the given step. */
function visit(
  ctx: SeedContext,
  patient: Patient,
  scenario: Scenario,
  start: string,
  options: { finished: boolean; dispense: boolean; labStage?: "ordered" | "sample-collected" | "in-progress" | "resulted" | "authorised" },
): Encounter {
  const facilityId = homeFacility(patient);
  const doctor = ctx.rng.pick(clinicians(ctx, facilityId));
  const nurse = staffFor(ctx, facilityId, "nurse");
  const isChild = ageInYears(patient.birthDate, ctx.now) < 16;
  const encounter = addEncounter(ctx, {
    patientId: patient.id,
    facilityId,
    practitionerId: doctor.id,
    // The clinic only has general outpatients and maternal and child health
    department: facilityId === FAC.OFA ? (scenario.department === "obg" ? "mch" : "gopd") : scenario.department,
    status: options.finished ? "finished" : "in-progress",
    start,
    end: options.finished ? addMinutesIso(start, ctx.rng.int(25, 70)) : undefined,
    reason: scenario.reason,
    soap: { subjective: scenario.subjective, objective: scenario.objective, assessment: scenario.assessment, plan: scenario.plan },
  });
  const vitals = { ...scenario.vitals };
  if (isChild) {
    delete vitals.systolic;
    delete vitals.diastolic;
    vitals.weight = Math.max(8, Math.round(ageInYears(patient.birthDate, ctx.now) * 3 + 8));
  }
  addVitals(ctx, encounter, vitals, addMinutesIso(start, -10), nurse.id);
  addCondition(ctx, encounter, scenario.icd, { clinicalStatus: options.finished && scenario.icd !== "I10" && scenario.icd !== "E11.9" ? "resolved" : "active" });
  const orderedAt = addMinutesIso(start, 15);
  for (const [loinc, value] of scenario.labs) {
    addLabOrder(ctx, encounter, loinc, { stage: options.labStage ?? "authorised", at: orderedAt, value });
  }
  for (const [rawDrug, rawQty, frequency] of scenario.drugs) {
    const [drugId, quantity] = adjustDrug(rawDrug, rawQty, patient, isChild);
    addPrescription(ctx, encounter, drugId, { quantity, frequency, dispensed: options.dispense, at: addMinutesIso(start, 30) });
  }
  return encounter;
}

export function seedClinical(ctx: SeedContext): void {
  seedStories(ctx);

  const storyIds = new Set<string>(Object.values(STORY));
  const generated = ctx.db.patients.filter((p) => !storyIds.has(p.id));
  const used = new Set<string>();
  const take = (filter: (p: Patient) => boolean): Patient | undefined => {
    const patient = generated.find((p) => !used.has(p.id) && filter(p));
    if (patient) used.add(patient.id);
    return patient;
  };
  const adult = (p: Patient) => ageInYears(p.birthDate, ctx.now) >= 18;
  const child = (p: Patient) => ageInYears(p.birthDate, ctx.now) < 16;
  const at = (facilityId: ID) => (p: Patient) => homeFacility(p) === facilityId;

  // Past visits for every generated patient
  for (const patient of generated) {
    const visits = ctx.rng.chance(0.4) ? 2 : 1;
    for (let v = 0; v < visits; v++) {
      const days = ctx.rng.int(4, 160);
      visit(ctx, patient, pickScenario(ctx, patient), daysAgo(ctx, days, clock(ctx.rng.int(8, 15), ctx.rng.pick([0, 15, 30, 45]))), { finished: true, dispense: true });
    }
  }

  seedToday(ctx, take, at, adult);
  seedExtraAdmissions(ctx, take, at, adult, child);
  seedWardCensus(ctx);
  settleInvoices(ctx);
}

type Take = (filter: (p: Patient) => boolean) => Patient | undefined;

/** Today's clinics: patients at every step from booked to seen-and-waiting-for-pharmacy. */
function seedToday(ctx: SeedContext, take: Take, at: (f: ID) => (p: Patient) => boolean, adult: (p: Patient) => boolean): void {
  type Step = "booked" | "arrived" | "triaged" | "in-progress" | "seen";
  const plan: Record<ID, [Step, string][]> = {
    [FAC.ILR]: [["seen", "08:00"], ["seen", "08:20"], ["in-progress", "09:00"], ["triaged", "09:30"], ["arrived", "10:00"], ["arrived", "10:15"], ["booked", "13:00"], ["booked", "14:30"]],
    [FAC.LAG]: [["seen", "08:30"], ["in-progress", "09:15"], ["triaged", "09:45"], ["arrived", "10:30"], ["booked", "15:00"]],
    [FAC.OFA]: [["seen", "08:45"], ["triaged", "09:30"], ["arrived", "10:00"]],
  };

  for (const [facilityId, steps] of Object.entries(plan)) {
    let queue = facilityId === FAC.ILR ? 3 : facilityId === FAC.LAG ? 1 : 0; // story patients already hold some numbers
    for (const [step, time] of steps) {
      const patient = take((p) => at(facilityId)(p) && adult(p)) ?? take(at(facilityId));
      if (!patient) continue;
      const start = daysAgo(ctx, 0, time);
      const doctor = ctx.rng.pick(clinicians(ctx, facilityId));
      const nurse = staffFor(ctx, facilityId, "nurse");
      const scenario = pickScenario(ctx, patient);

      if (step === "booked") {
        addAppointment(ctx, { patientId: patient.id, facilityId, practitionerId: doctor.id, department: "gopd", start, status: "booked", reason: scenario.reason });
        continue;
      }
      queue += 1;
      let encounter: Encounter;
      if (step === "seen" || step === "in-progress") {
        encounter = visit(ctx, patient, scenario, start, {
          finished: step === "seen",
          dispense: false,
          // Spread lab work across the lab queue's columns
          labStage: step === "in-progress" ? (facilityId === FAC.LAG ? "in-progress" : "ordered") : queue % 2 === 0 ? "resulted" : "sample-collected",
        });
        if (step === "seen" && facilityId === FAC.ILR && queue % 2 === 1) {
          addImagingOrder(ctx, encounter, "img-cxr", { stage: "ordered", at: addMinutesIso(start, 20) });
        }
      } else {
        encounter = addEncounter(ctx, {
          patientId: patient.id, facilityId, practitionerId: doctor.id, department: "gopd",
          status: step === "arrived" ? "arrived" : "triaged", start, reason: scenario.reason,
        });
        if (step === "triaged") addVitals(ctx, encounter, scenario.vitals, addMinutesIso(start, 10), nurse.id);
      }
      addAppointment(ctx, {
        patientId: patient.id, facilityId, practitionerId: doctor.id, department: "gopd", start,
        status: step === "seen" ? "fulfilled" : "checked-in", reason: scenario.reason, queueNumber: queue, encounterId: encounter.id,
      });
    }
  }

  // Yesterday: one no-show and one cancellation
  const noShow = take(at(FAC.ILR));
  if (noShow) addAppointment(ctx, { patientId: noShow.id, facilityId: FAC.ILR, practitionerId: staffFor(ctx, FAC.ILR, "doctor").id, department: "gopd", start: daysAgo(ctx, 1, "11:00"), status: "noshow", reason: "Follow-up visit" });
  const cancelled = take(at(FAC.LAG));
  if (cancelled) addAppointment(ctx, { patientId: cancelled.id, facilityId: FAC.LAG, practitionerId: staffFor(ctx, FAC.LAG, "doctor").id, department: "gopd", start: daysAgo(ctx, -2, "10:00"), status: "cancelled", reason: "Medical check-up" });
}

function seedExtraAdmissions(
  ctx: SeedContext,
  take: Take,
  at: (f: ID) => (p: Patient) => boolean,
  adult: (p: Patient) => boolean,
  child: (p: Patient) => boolean,
): void {
  const physician = staffFor(ctx, FAC.ILR, "doctor");
  const nurse = staffFor(ctx, FAC.ILR, "nurse");

  // Pneumonia on the male medical ward, day 2
  const man = take((p) => at(FAC.ILR)(p) && adult(p) && p.gender === "male");
  if (man) {
    const start = daysAgo(ctx, 2, "16:20");
    let encounter = addEncounter(ctx, {
      patientId: man.id, facilityId: FAC.ILR, practitionerId: physician.id, department: "emer", cls: "EMER", status: "in-progress",
      start, reason: "Cough with fever and chest pain", fee: "CONS-EMER",
      soap: { subjective: "Productive cough, fever and right-sided chest pain for 4 days.", objective: "RR 28, SpO2 91%, bronchial breathing right base.", assessment: "Community-acquired pneumonia.", plan: "Admit. Oxygen, IV ceftriaxone, oral azithromycin, chest X-ray." },
    });
    addVitals(ctx, encounter, { temperature: 39.0, heartRate: 112, respiratoryRate: 28, spo2: 91, systolic: 118, diastolic: 72 }, addMinutesIso(start, 5), nurse.id);
    addCondition(ctx, encounter, "J18.9");
    addLabOrder(ctx, encounter, "6690-2", { stage: "authorised", at: addMinutesIso(start, 20), value: 17.8, priority: "urgent" });
    addLabOrder(ctx, encounter, "1988-5", { stage: "authorised", at: addMinutesIso(start, 20), value: 96, priority: "urgent" });
    addImagingOrder(ctx, encounter, "img-cxr", { stage: "authorised", at: addMinutesIso(start, 30), conclusion: "Right lower lobe consolidation with air bronchograms." });
    encounter = admit(ctx, encounter, "mmw", addMinutesIso(start, 90), "Community-acquired pneumonia");
    chargeBedDays(ctx, encounter, 2);
    addPrescription(ctx, encounter, "drug-ceftriaxone", { quantity: 3, dose: "1 g", frequency: "Daily", durationDays: 3, dispensed: true, longTerm: true, at: addMinutesIso(start, 40) });
    addPrescription(ctx, encounter, "drug-azithro", { quantity: 3, frequency: "Daily for 3 days", durationDays: 3, dispensed: true, longTerm: true, at: addMinutesIso(start, 40) });
    addNursingNote(ctx, encounter, "On 3 L/min oxygen. Temperature settling with paracetamol. Encouraged to cough and do breathing exercises.", daysAgo(ctx, 1, "10:00"), "morning", nurse.id);
  }

  // A child with gastroenteritis and dehydration, admitted this morning
  const kid = take((p) => at(FAC.ILR)(p) && child(p));
  if (kid) {
    const start = daysAgo(ctx, 0, "07:40");
    let encounter = addEncounter(ctx, {
      patientId: kid.id, facilityId: FAC.ILR, practitionerId: physician.id, department: "paed", cls: "EMER", status: "in-progress",
      start, reason: "Vomiting and watery stools since yesterday", fee: "CONS-EMER",
      soap: { subjective: "Vomiting everything and passing watery stool many times since yesterday.", objective: "Sunken eyes, reduced skin turgor, weak but alert.", assessment: "Acute gastroenteritis with moderate dehydration.", plan: "Admit. IV fluids, oral rehydration when vomiting stops, zinc." },
    });
    addVitals(ctx, encounter, { temperature: 37.9, heartRate: 128, respiratoryRate: 28 }, addMinutesIso(start, 5), nurse.id);
    addCondition(ctx, encounter, "A09");
    addCondition(ctx, encounter, "E86");
    addLabOrder(ctx, encounter, "2951-2", { stage: "resulted", at: addMinutesIso(start, 20), value: 131, priority: "urgent" });
    addLabOrder(ctx, encounter, "2823-3", { stage: "resulted", at: addMinutesIso(start, 20), value: 3.2, priority: "urgent" });
    encounter = admit(ctx, encounter, "paed", addMinutesIso(start, 60), "Gastroenteritis with dehydration");
    chargeBedDays(ctx, encounter, 1);
    addPrescription(ctx, encounter, "drug-ringers", { quantity: 2, dose: "20 mL/kg", frequency: "Over 4 hours", durationDays: 1, dispensed: true, longTerm: true, at: addMinutesIso(start, 30) });
    addPrescription(ctx, encounter, "drug-zinc", { quantity: 10, dose: "20 mg", frequency: "Daily", durationDays: 10, dispensed: false, at: addMinutesIso(start, 30) });
  }

  // Two past deliveries, already discharged: good material for claims
  const obstetrician = staffFor(ctx, FAC.ILR, "specialist");
  const midwife = ctx.db.practitioners.find((p) => p.name.given === "Grace" && p.role === "nurse")!;
  for (const [daysBack, procedureId, icd, stayDays] of [[10, "proc-svd", "O80.9", 2], [12, "proc-cs", "O82.9", 4]] as const) {
    const mother = take((p) => at(FAC.ILR)(p) && adult(p) && p.gender === "female" && ageInYears(p.birthDate, ctx.now) < 45);
    if (!mother) continue;
    const obg = ctx.db.practitioners.find((p) => p.specialty === "Obstetrics and gynaecology") ?? obstetrician;
    const start = daysAgo(ctx, daysBack, "05:30");
    let encounter = addEncounter(ctx, {
      patientId: mother.id, facilityId: FAC.ILR, practitionerId: obg.id, department: "obg", cls: "EMER", status: "in-progress",
      start, reason: "In labour", fee: "CONS-EMER",
    });
    encounter = admit(ctx, encounter, "mat", addMinutesIso(start, 30), "Labour");
    addCondition(ctx, encounter, icd);
    seedCharge(ctx, {
      patientId: mother.id, encounterId: encounter.id, facilityId: FAC.ILR, category: "procedure",
      code: procedureId === "proc-cs" ? "59510" : "59400", description: procedureId === "proc-cs" ? "Caesarean section" : "Spontaneous vaginal delivery",
      unitPriceKobo: priceOf(ctx, FAC.ILR, procedureId === "proc-cs" ? "59510" : "59400"),
      sourceType: procedureId === "proc-cs" ? "TheatreBooking" : "Encounter", sourceId: encounter.id, at: addMinutesIso(start, 240), by: obg.id,
    });
    addPrescription(ctx, encounter, "drug-oxytocin", { quantity: 1, dose: "10 IU", frequency: "Stat", durationDays: 1, dispensed: true, at: addMinutesIso(start, 200) });
    chargeBedDays(ctx, encounter, stayDays);
    addNursingNote(ctx, encounter, "Delivered a live baby. Mother and baby stable. Breastfeeding started within the first hour.", addMinutesIso(start, 300), "morning", midwife.id);

    if (procedureId === "proc-cs") {
      const coordinator = staffFor(ctx, FAC.ILR, "theatre-coordinator");
      const anaesthetist = ctx.db.practitioners.find((p) => p.specialty === "Anaesthesia")!;
      ctx.db.theatreBookings.push({
        id: nextId(ctx, "thb"),
        ...stamp(FAC.ILR, addMinutesIso(start, 60), coordinator.id),
        patientId: mother.id,
        encounterId: encounter.id,
        procedureId,
        theatreName: "Theatre 2 (obstetric)",
        scheduledStart: addMinutesIso(start, 150),
        durationMinutes: 60,
        team: [
          { practitionerId: obg.id, role: "surgeon" },
          { practitionerId: anaesthetist.id, role: "anaesthetist" },
          { practitionerId: coordinator.id, role: "scrub-nurse" },
          { practitionerId: midwife.id, role: "circulating-nurse" },
        ],
        bookingStatus: "completed",
        preOpChecklist: ["Consent signed", "Blood cross-matched", "Anaesthetic review", "Catheter passed"].map((label) => ({ label, done: true, doneBy: coordinator.id, doneAt: addMinutesIso(start, 120) })),
        postOpChecklist: ["Swab and instrument count correct", "Baby's Apgar scores recorded", "Post-op orders written"].map((label) => ({ label, done: true, doneBy: coordinator.id, doneAt: addMinutesIso(start, 220) })),
        operationNote: "Emergency lower segment caesarean section under spinal anaesthesia for failure to progress. Live female baby, 3.2 kg, Apgar 8 and 9. Estimated blood loss 600 mL. Uterus closed in two layers.",
      });
    }

    const dischargedAt = daysAgo(ctx, daysBack - stayDays, "11:00");
    const summary = `Admitted in labour. ${procedureId === "proc-cs" ? "Emergency caesarean section for failure to progress" : "Normal vaginal delivery"}. Uneventful recovery. Discharged home with baby on ferrous sulfate and folic acid. Postnatal clinic in 6 weeks.`;
    patchEncounter(ctx, encounter.id, {
      encounterStatus: "finished",
      periodEnd: dischargedAt,
      hospitalisation: { ...encounter.hospitalisation!, dischargedAt, dischargedBy: obg.id, dischargeSummary: summary, dischargeDisposition: "home" },
    });
    const bed = ctx.db.beds.find((b) => b.id === encounter.hospitalisation!.bedId)!;
    bed.bedStatus = "available";
    bed.patientId = null;
    bed.encounterId = null;
    ctx.db.documents.push({
      id: nextId(ctx, "doc"),
      resourceType: "DocumentReference",
      ...stamp(FAC.ILR, dischargedAt, obg.id),
      patientId: mother.id,
      encounterId: encounter.id,
      title: "Discharge summary",
      kind: "discharge-summary",
      body: summary,
    });
  }
}

/**
 * Pay off past invoices. Most are fully paid; a few are left part-paid or
 * unpaid so the outstanding balances screen has something to show.
 * Today's invoices are left for the cashier.
 */
function settleInvoices(ctx: SeedContext): void {
  const todayStart = daysAgo(ctx, 0, "00:00");
  // The Offa clinic has no cashier; its front desk takes payments
  const cashierFor = (facilityId: ID) => staffList(ctx, facilityId, "cashier")[0] ?? staffFor(ctx, facilityId, "front-desk");
  for (const invoice of [...ctx.db.invoices]) {
    const encounter = ctx.db.encounters.find((e) => e.id === invoice.encounterId);
    if (!encounter) continue;
    const share = invoice.patientShareKobo;
    if (share === 0) continue;

    // Self-paying inpatients pay a deposit
    if (encounter.encounterStatus === "in-progress" && encounter.class === "IMP") {
      if (!invoice.coverageId) seedPayment(ctx, invoice.id, 5_000_000, "pos", addMinutesIso(encounter.periodStart, 90), cashierFor(invoice.facilityId).id);
      continue;
    }
    if (encounter.encounterStatus !== "finished" || encounter.periodStart >= todayStart) continue;

    const roll = ctx.rng.next();
    const method = ctx.rng.pick(["cash", "pos", "pos", "bank-transfer"] as const);
    const paidAt = addMinutesIso(encounter.periodEnd ?? encounter.periodStart, 20);
    const cashier = cashierFor(invoice.facilityId);
    if (roll < 0.08) continue; // unpaid
    if (roll < 0.2) {
      seedPayment(ctx, invoice.id, Math.round(share / 2 / 100) * 100, method, paidAt, cashier.id);
      continue;
    }
    seedPayment(ctx, invoice.id, share, method, paidAt, cashier.id);
  }
}
