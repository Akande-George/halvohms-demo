/**
 * Hand-written clinical stories for the 10 story patients (see STORY in patients.ts).
 * These give every module something meaningful to show on day one:
 * a patient waiting for the doctor, a prescription waiting at pharmacy,
 * admissions with nursing notes and a MAR, an operation today, a referral.
 */
import type { Encounter, ID, ISODateTime, Practitioner, PreAuthStatus } from "@/lib/types";
import { icd10 } from "@/lib/codes/icd10";
import { findProcedure, procedureCoding } from "@/lib/codes/procedures";
import { addMinutesIso } from "@/lib/utils/time";
import { daysAgo, nextId, stamp, type SeedContext } from "./context";
import { facilityNames } from "./profile";
import { priceOf } from "./charges";
import {
  addAppointment,
  addCondition,
  addEncounter,
  addImagingOrder,
  addLabOrder,
  addMarEntries,
  addNursingNote,
  addPrescription,
  addVitals,
  admit,
  chargeBedDays,
  staffFor,
} from "./clinical-helpers";
import { FAC } from "./organisation";
import { STORY } from "./patients";

/** Find a staff member by first name (names in the seed are unique enough). */
function staff(ctx: SeedContext, given: string): Practitioner {
  const found = ctx.db.practitioners.find((p) => p.name.given === given);
  if (!found) throw new Error(`No staff member called ${given}`);
  return found;
}

/** A pre-authorisation for a procedure, with the HMO's response. */
function preAuth(
  ctx: SeedContext,
  encounter: Encounter,
  procedureId: ID,
  diagnosisCode: string,
  status: PreAuthStatus,
  requestedAt: ISODateTime,
  note?: string,
): void {
  const procedure = findProcedure(procedureId)!;
  const coverage = ctx.db.coverages.find((c) => c.patientId === encounter.patientId)!;
  const amountKobo = priceOf(ctx, encounter.facilityId, procedure.code);
  const rep = ctx.db.practitioners.find((p) => p.role === "hmo-rep" && p.payerId === coverage.payerId);
  const responded = status !== "requested";
  ctx.db.preAuthorisations.push({
    id: nextId(ctx, "pa"),
    ...stamp(encounter.facilityId, requestedAt, encounter.practitionerId ?? encounter.createdBy),
    patientId: encounter.patientId,
    coverageId: coverage.id,
    payerId: coverage.payerId,
    encounterId: encounter.id,
    services: [{ code: procedureCoding(procedure), amountKobo }],
    totalKobo: amountKobo,
    diagnosis: [icd10(diagnosisCode)],
    preAuthStatus: status,
    authCode: status === "approved" ? `PA-${ctx.rng.int(100_000, 999_999)}` : undefined,
    requestedBy: encounter.practitionerId ?? encounter.createdBy,
    requestedAt,
    respondedBy: responded ? (rep?.id ?? "system") : undefined,
    respondedAt: responded ? addMinutesIso(requestedAt, 95) : undefined,
    responseNote: note,
  });
}

export function seedStories(ctx: SeedContext): void {
  fatimah(ctx);
  tajudeen(ctx);
  emeka(ctx);
  kemi(ctx);
  ibrahim(ctx);
  grace(ctx);
  abdulrahman(ctx);
  blessing(ctx);
  yetunde(ctx);
  musa(ctx);
}

// Pregnant (38 weeks today), anaemic, breech at 36 weeks: elective caesarean section booked for tomorrow.
// Her antenatal register entry and visits are in maternity.ts.
function fatimah(ctx: SeedContext): void {
  const doctor = staff(ctx, "Folasade");
  const nurse = staff(ctx, "Grace");
  const booking = addEncounter(ctx, {
    patientId: STORY.FATIMAH, facilityId: FAC.ILR, practitionerId: doctor.id, department: "obg", status: "finished",
    start: daysAgo(ctx, 70, "09:30"), end: daysAgo(ctx, 70, "10:20"), reason: "Antenatal booking visit", fee: "CONS-SPEC",
    soap: {
      subjective: "G2P1, booking at 28 weeks. No bleeding or pain. Feels tired lately.",
      objective: "Pale conjunctivae. Fundal height 28 cm. Fetal heart heard.",
      assessment: "Singleton pregnancy at 28 weeks with anaemia.",
      plan: "Routine antenatal tests, obstetric scan, haematinics and IPTp. Review in 4 weeks.",
    },
  });
  addVitals(ctx, booking, { systolic: 118, diastolic: 74, heartRate: 92, temperature: 36.8, weight: 71, height: 163 }, daysAgo(ctx, 70, "09:10"), nurse.id);
  addCondition(ctx, booking, "Z34.9");
  addCondition(ctx, booking, "D64.9", { note: "Anaemia in pregnancy" });
  const at = daysAgo(ctx, 70, "10:00");
  addLabOrder(ctx, booking, "718-7", { stage: "authorised", at, value: 9.8 });
  addLabOrder(ctx, booking, "883-9", { stage: "authorised", at, value: "O" });
  addLabOrder(ctx, booking, "10331-7", { stage: "authorised", at, value: "Positive" });
  addLabOrder(ctx, booking, "31201-7", { stage: "authorised", at });
  addLabOrder(ctx, booking, "5196-1", { stage: "authorised", at });
  addLabOrder(ctx, booking, "5804-0", { stage: "authorised", at });
  addImagingOrder(ctx, booking, "img-us-obs", { stage: "authorised", at, conclusion: "Single live intrauterine fetus. Gestational age 28 weeks 2 days by biometry. Normal liquor volume. Placenta fundal." });
  addPrescription(ctx, booking, "drug-ferrous", { quantity: 30, frequency: "Daily", durationDays: 30, dispensed: true, at });
  addPrescription(ctx, booking, "drug-folic", { quantity: 30, frequency: "Daily", durationDays: 30, dispensed: true, at });
  addPrescription(ctx, booking, "drug-sp", { quantity: 1, frequency: "Single dose (IPTp)", durationDays: 1, dispensed: true, at });

  const review = addEncounter(ctx, {
    patientId: STORY.FATIMAH, facilityId: FAC.ILR, practitionerId: doctor.id, department: "obg", status: "finished",
    start: daysAgo(ctx, 14, "10:00"), end: daysAgo(ctx, 14, "10:40"), reason: "Antenatal review at 36 weeks", fee: "CONS-FU",
    soap: {
      subjective: "No complaints. Good fetal movements.",
      objective: "BP 128/82. Fundal height 35 cm. Head felt at the fundus.",
      assessment: "Breech presentation at 36 weeks. Anaemia improving.",
      plan: "Scan confirms breech. Counselled; she chose elective caesarean section at 38 weeks. Pre-authorisation requested.",
    },
  });
  addVitals(ctx, review, { systolic: 128, diastolic: 82, heartRate: 86, temperature: 36.6, weight: 78 }, daysAgo(ctx, 14, "09:40"), nurse.id);
  addLabOrder(ctx, review, "718-7", { stage: "authorised", at: daysAgo(ctx, 14, "10:30"), value: 10.4 });
  addImagingOrder(ctx, review, "img-us-obs", { stage: "authorised", at: daysAgo(ctx, 14, "10:30"), conclusion: "Single live fetus in breech presentation. Estimated fetal weight 2.9 kg. Adequate liquor." });
  preAuth(ctx, review, "proc-cs", "Z34.9", "approved", daysAgo(ctx, 13, "11:00"), "Approved for elective caesarean section. Valid 30 days.");

  addAppointment(ctx, {
    patientId: STORY.FATIMAH, facilityId: FAC.ILR, practitionerId: doctor.id, department: "obg",
    start: daysAgo(ctx, 0, "11:00"), minutes: 30, status: "booked", reason: "Pre-operative review before caesarean section",
  });

  ctx.db.theatreBookings.push({
    id: nextId(ctx, "thb"),
    ...stamp(FAC.ILR, daysAgo(ctx, 13, "12:00"), staff(ctx, "Patience").id),
    patientId: STORY.FATIMAH,
    encounterId: review.id,
    procedureId: "proc-cs",
    theatreName: "Theatre 2 (obstetric)",
    scheduledStart: daysAgo(ctx, -1, "09:00"),
    durationMinutes: 60,
    team: [
      { practitionerId: doctor.id, role: "surgeon" },
      { practitionerId: staff(ctx, "Yusuf").id, role: "assistant" },
      { practitionerId: staff(ctx, "Olumide").id, role: "anaesthetist" },
      { practitionerId: staff(ctx, "Patience").id, role: "scrub-nurse" },
      { practitionerId: nurse.id, role: "circulating-nurse" },
    ],
    bookingStatus: "scheduled",
    preOpChecklist: [
      { label: "Consent for caesarean section signed", done: true, doneBy: doctor.id, doneAt: daysAgo(ctx, 14, "10:35") },
      { label: "HMO pre-authorisation approved", done: true, doneBy: staff(ctx, "Patience").id, doneAt: daysAgo(ctx, 13, "12:00") },
      { label: "Two units of blood grouped and cross-matched", done: false },
      { label: "Anaesthetic review", done: false },
      { label: "Nil by mouth from midnight", done: false },
    ],
    postOpChecklist: [
      { label: "Swab and instrument count correct", done: false },
      { label: "Baby's Apgar scores recorded", done: false },
      { label: "Post-op orders written", done: false },
    ],
  });
}

// Long-term hypertension and diabetes. Triaged this morning, waiting for the consultant.
function tajudeen(ctx: SeedContext): void {
  const doctor = staff(ctx, "Chinedu");
  const nurse = staff(ctx, "Bukola");
  const visits = [
    { days: 180, sys: 168, dia: 102, fbs: 186, a1c: 8.9 },
    { days: 90, sys: 152, dia: 96, fbs: 162, a1c: 8.1 },
    { days: 30, sys: 146, dia: 92, fbs: 141, a1c: 7.4 },
  ];
  visits.forEach((visit, index) => {
    const last = index === visits.length - 1;
    const encounter = addEncounter(ctx, {
      patientId: STORY.TAJUDEEN, facilityId: FAC.ILR, practitionerId: doctor.id, department: "med", status: "finished",
      start: daysAgo(ctx, visit.days, "10:00"), end: daysAgo(ctx, visit.days, "10:30"),
      reason: index === 0 ? "Headaches and frequent urination" : "Hypertension and diabetes review",
      fee: index === 0 ? "CONS-SPEC" : "CONS-FU",
      soap: {
        subjective: index === 0 ? "Morning headaches for 2 months. Passing urine often at night." : "Taking drugs regularly. Occasional dizziness.",
        objective: `BP ${visit.sys}/${visit.dia}. BMI 31.`,
        assessment: "Essential hypertension and type 2 diabetes, not yet at target.",
        plan: "Continue amlodipine and metformin. Low-salt, low-sugar diet. Walk 30 minutes daily.",
      },
    });
    addVitals(ctx, encounter, { systolic: visit.sys, diastolic: visit.dia, heartRate: 84, temperature: 36.7, weight: 93 - index, height: 172 }, daysAgo(ctx, visit.days, "09:40"), nurse.id);
    if (index === 0) {
      addCondition(ctx, encounter, "I10");
      addCondition(ctx, encounter, "E11.9");
    }
    const at = daysAgo(ctx, visit.days, "10:20");
    addLabOrder(ctx, encounter, "1558-6", { stage: "authorised", at, value: visit.fbs });
    addLabOrder(ctx, encounter, "4548-4", { stage: "authorised", at, value: visit.a1c });
    if (index !== 1) addLabOrder(ctx, encounter, "2160-0", { stage: "authorised", at, value: 1.1 });
    // Only the latest prescriptions stay active, so a new amlodipine order raises a duplicate warning
    addPrescription(ctx, encounter, "drug-amlodipine", { quantity: 30, frequency: "Daily", durationDays: 30, dispensed: true, longTerm: last, at });
    addPrescription(ctx, encounter, "drug-metformin", { quantity: 60, dose: "1 tablet", frequency: "BD with meals", durationDays: 30, dispensed: true, longTerm: last, at });
  });

  const triagedAt = daysAgo(ctx, 0, "08:45");
  const today = addEncounter(ctx, {
    patientId: STORY.TAJUDEEN, facilityId: FAC.ILR, practitionerId: doctor.id, department: "med", status: "triaged",
    start: daysAgo(ctx, 0, "08:30"), reason: "Hypertension and diabetes review", fee: "CONS-FU",
  });
  addVitals(ctx, today, { systolic: 162, diastolic: 98, heartRate: 88, respiratoryRate: 18, temperature: 36.7, spo2: 97, weight: 92, height: 172, bmi: 31.1 }, triagedAt, nurse.id);
  addAppointment(ctx, {
    patientId: STORY.TAJUDEEN, facilityId: FAC.ILR, practitionerId: doctor.id, department: "med",
    start: daysAgo(ctx, 0, "08:30"), minutes: 30, status: "checked-in", reason: "Hypertension and diabetes review", queueNumber: 3, encounterId: today.id,
  });
}

// Malaria in Lagos. Seen this morning; artemether-lumefantrine waiting at the pharmacy.
function emeka(ctx: SeedContext): void {
  const doctor = staff(ctx, "Oluwaseun");
  const nurse = staff(ctx, "Blessing");
  const start = daysAgo(ctx, 0, "08:15");
  const encounter = addEncounter(ctx, {
    patientId: STORY.EMEKA, facilityId: FAC.LAG, practitionerId: doctor.id, department: "gopd", status: "finished",
    start, end: daysAgo(ctx, 0, "09:40"), reason: "Fever, chills and body aches for 3 days",
    soap: {
      subjective: "Fever with chills and headache for 3 days. Bitter taste in mouth. No cough.",
      objective: "Temp 38.9 °C. Mild pallor. No neck stiffness.",
      assessment: "Uncomplicated falciparum malaria.",
      plan: "Artemether-lumefantrine for 3 days, paracetamol, plenty of fluids. Return if vomiting or confusion.",
    },
  });
  addVitals(ctx, encounter, { systolic: 122, diastolic: 78, heartRate: 104, respiratoryRate: 20, temperature: 38.9, spo2: 98, weight: 78 }, daysAgo(ctx, 0, "08:25"), nurse.id);
  addLabOrder(ctx, encounter, "32700-7", { stage: "authorised", at: daysAgo(ctx, 0, "08:50"), value: "Seen ++", priority: "urgent" });
  addLabOrder(ctx, encounter, "718-7", { stage: "authorised", at: daysAgo(ctx, 0, "08:50"), value: 13.6 });
  addCondition(ctx, encounter, "B50.9");
  addPrescription(ctx, encounter, "drug-al", { quantity: 1, dose: "4 tablets", frequency: "BD for 3 days", durationDays: 3, instructions: "Take with fatty food or milk", dispensed: false, at: daysAgo(ctx, 0, "09:35") });
  addPrescription(ctx, encounter, "drug-pcm-500", { quantity: 18, dose: "2 tablets", frequency: "TDS", durationDays: 3, dispensed: false, at: daysAgo(ctx, 0, "09:35") });
  addAppointment(ctx, {
    patientId: STORY.EMEKA, facilityId: FAC.LAG, practitionerId: doctor.id, department: "gopd",
    start, status: "fulfilled", reason: "Fever", queueNumber: 1, encounterId: encounter.id,
  });
}

// Severe penicillin allergy. Booked today in Ilorin: prescribing amoxicillin should raise a warning.
function kemi(ctx: SeedContext): void {
  const lagDoctor = staff(ctx, "Oluwaseun");
  const ilrDoctor = staff(ctx, "Kehinde");
  const uti = addEncounter(ctx, {
    patientId: STORY.KEMI, facilityId: FAC.LAG, practitionerId: lagDoctor.id, department: "gopd", status: "finished",
    start: daysAgo(ctx, 150, "11:00"), end: daysAgo(ctx, 150, "11:30"), reason: "Painful urination",
    soap: { subjective: "Burning urination and frequency for 4 days.", objective: "Suprapubic tenderness. Afebrile.", assessment: "Uncomplicated urinary tract infection.", plan: "Nitrofurantoin for 5 days (penicillin allergy noted)." },
  });
  addVitals(ctx, uti, { systolic: 124, diastolic: 80, temperature: 37.2, heartRate: 80 }, daysAgo(ctx, 150, "10:50"), staff(ctx, "Temitope").id);
  addLabOrder(ctx, uti, "5804-0", { stage: "authorised", at: daysAgo(ctx, 150, "11:10"), value: "Trace" });
  addCondition(ctx, uti, "N39.0", { clinicalStatus: "resolved" });
  addPrescription(ctx, uti, "drug-nitrofurantoin", { quantity: 10, durationDays: 5, dispensed: true, at: daysAgo(ctx, 150, "11:25") });

  const back = addEncounter(ctx, {
    patientId: STORY.KEMI, facilityId: FAC.ILR, practitionerId: ilrDoctor.id, department: "gopd", status: "finished",
    start: daysAgo(ctx, 20, "14:00"), end: daysAgo(ctx, 20, "14:25"), reason: "Lower back pain while visiting family in Ilorin",
    soap: { subjective: "Low back pain after a long road trip from Lagos.", objective: "Paraspinal muscle tenderness. No neurological signs.", assessment: "Mechanical low back pain.", plan: "Diclofenac for 5 days, back exercises." },
  });
  addCondition(ctx, back, "M54.5", { clinicalStatus: "resolved" });
  addPrescription(ctx, back, "drug-diclofenac", { quantity: 10, frequency: "BD after food", durationDays: 5, dispensed: true, at: daysAgo(ctx, 20, "14:20") });

  addAppointment(ctx, {
    patientId: STORY.KEMI, facilityId: FAC.ILR, practitionerId: ilrDoctor.id, department: "gopd",
    start: daysAgo(ctx, 0, "10:30"), status: "booked", reason: "Sore throat and fever",
  });
}

// A child at the Offa clinic with severe malaria and anaemia, referred to Ilorin.
function ibrahim(ctx: SeedContext): void {
  const doctor = staff(ctx, "Abdulwaheed");
  const nurse = staff(ctx, "Kafayat");
  const start = daysAgo(ctx, 2, "10:15");
  const encounter = addEncounter(ctx, {
    patientId: STORY.IBRAHIM, facilityId: FAC.OFA, practitionerId: doctor.id, department: "mch", status: "finished",
    start, end: daysAgo(ctx, 2, "12:30"), reason: "High fever and weakness for 4 days",
    soap: {
      subjective: "Fever for 4 days, poor appetite, very weak since yesterday. Mother says he looks pale.",
      objective: "Temp 39.2 °C, HR 130, marked pallor, no jaundice. Alert.",
      assessment: "Severe malaria with severe anaemia.",
      plan: `IV artesunate started. Refer urgently to ${facilityNames(ctx.profile).main} paediatrics for transfusion and monitoring.`,
    },
  });
  addVitals(ctx, encounter, { temperature: 39.2, heartRate: 130, respiratoryRate: 30, spo2: 95, weight: 18 }, daysAgo(ctx, 2, "10:20"), nurse.id);
  addLabOrder(ctx, encounter, "32700-7", { stage: "authorised", at: daysAgo(ctx, 2, "10:40"), value: "Seen +++", priority: "stat" });
  addLabOrder(ctx, encounter, "718-7", { stage: "authorised", at: daysAgo(ctx, 2, "10:40"), value: 6.8, priority: "stat" });
  addCondition(ctx, encounter, "B50.9");
  addCondition(ctx, encounter, "D64.9");
  addPrescription(ctx, encounter, "drug-artesunate-inj", { quantity: 2, dose: "2.4 mg/kg (43 mg)", frequency: "At 0, 12, 24 h then daily", durationDays: 1, dispensed: true, at: daysAgo(ctx, 2, "11:00") });
  addPrescription(ctx, encounter, "drug-pcm-syrup", { quantity: 1, dose: "10 mL", frequency: "TDS", durationDays: 3, dispensed: true, at: daysAgo(ctx, 2, "11:00") });

  ctx.db.serviceRequests.push({
    id: nextId(ctx, "sr"),
    resourceType: "ServiceRequest",
    ...stamp(FAC.OFA, daysAgo(ctx, 2, "12:20"), doctor.id),
    patientId: STORY.IBRAHIM,
    encounterId: encounter.id,
    category: "referral",
    code: { system: "LOCAL", code: "REF-PAED", display: "Referral to paediatrics" },
    priority: "urgent",
    stage: "ordered",
    requesterId: doctor.id,
    requestedAt: daysAgo(ctx, 2, "12:20"),
    targetFacilityId: FAC.ILR,
    clinicalNote: "Severe falciparum malaria with Hb 6.8 g/dL. First dose of IV artesunate given. Needs paediatric review and possible blood transfusion.",
  });
  ctx.db.documents.push({
    id: nextId(ctx, "doc"),
    resourceType: "DocumentReference",
    ...stamp(FAC.OFA, daysAgo(ctx, 2, "12:25"), doctor.id),
    patientId: STORY.IBRAHIM,
    encounterId: encounter.id,
    title: `Referral letter to ${facilityNames(ctx.profile).main}`,
    kind: "referral-letter",
    body: "Dear colleague, please see this 8-year-old boy with severe falciparum malaria (MP +++) and severe anaemia (Hb 6.8 g/dL). He received IV artesunate 43 mg at 11:00. Genotype AS. Weight 18 kg. Thank you. Dr A. Raji, Medical officer in charge, Offa clinic.",
  });
}

// Elderly woman with heart failure, on the female medical ward for 3 days.
function grace(ctx: SeedContext): void {
  const emergencyDoctor = staff(ctx, "Aisha");
  const nurseDay = staff(ctx, "Bukola");
  const nurseNight = staff(ctx, "Maryam");
  const start = daysAgo(ctx, 3, "19:40");
  let encounter = addEncounter(ctx, {
    patientId: STORY.GRACE, facilityId: FAC.ILR, practitionerId: emergencyDoctor.id, department: "emer", cls: "EMER", status: "in-progress",
    start, reason: "Breathlessness and swollen legs", fee: "CONS-EMER",
    soap: {
      subjective: "Breathless for a week, now even at rest. Cannot lie flat. Legs swollen.",
      objective: "RR 26, SpO2 89% on air, bilateral basal crackles, pitting oedema to the knees, raised JVP.",
      assessment: "Acute decompensated heart failure on background hypertension.",
      plan: "Admit to female medical ward. Oxygen, IV furosemide, daily weights, fluid chart. Consultant physician review.",
    },
  });
  addVitals(ctx, encounter, { systolic: 150, diastolic: 95, heartRate: 108, respiratoryRate: 26, temperature: 36.9, spo2: 89, weight: 74 }, addMinutesIso(start, 5), nurseNight.id);
  addCondition(ctx, encounter, "I50.9");
  addCondition(ctx, encounter, "I10");
  const at = addMinutesIso(start, 30);
  addLabOrder(ctx, encounter, "2160-0", { stage: "authorised", at, value: 1.6, priority: "urgent" });
  addLabOrder(ctx, encounter, "2823-3", { stage: "authorised", at, value: 4.2, priority: "urgent" });
  addLabOrder(ctx, encounter, "2951-2", { stage: "authorised", at, value: 133, priority: "urgent" });
  addLabOrder(ctx, encounter, "10839-9", { stage: "authorised", at, value: 0.02, priority: "urgent" });
  addImagingOrder(ctx, encounter, "img-cxr", { stage: "authorised", at, conclusion: "Cardiomegaly with bilateral small pleural effusions and upper lobe diversion, in keeping with pulmonary oedema." });
  encounter = admit(ctx, encounter, "fmw", addMinutesIso(start, 90), "Acute decompensated heart failure");
  chargeBedDays(ctx, encounter, 3);

  const furosemide = addPrescription(ctx, encounter, "drug-furosemide", { quantity: 7, dose: "40 mg", frequency: "Daily in the morning", durationDays: 7, dispensed: true, longTerm: true, at });
  const lisinopril = addPrescription(ctx, encounter, "drug-lisinopril", { quantity: 7, frequency: "Daily", durationDays: 7, dispensed: true, longTerm: true, at });
  const enoxaparin = addPrescription(ctx, encounter, "drug-enoxaparin", { quantity: 5, dose: "40 mg", frequency: "Daily", durationDays: 5, dispensed: true, longTerm: true, at });
  for (const [request, time] of [[furosemide, "08:00"], [lisinopril, "09:00"], [enoxaparin, "18:00"]] as const) {
    addMarEntries(ctx, encounter, request, [
      [daysAgo(ctx, 2, time), "given"],
      [daysAgo(ctx, 1, time), request === lisinopril ? "refused" : "given"],
      [daysAgo(ctx, 0, time), time === "18:00" ? "due" : "given"],
    ], time === "18:00" ? nurseNight.id : nurseDay.id);
  }

  addNursingNote(ctx, encounter, "Admitted from emergency by wheelchair. Propped up in bed, on 2 L/min oxygen by nasal prongs. SpO2 94% on oxygen. Fluid chart started.", daysAgo(ctx, 3, "21:30"), "night", nurseNight.id);
  addNursingNote(ctx, encounter, "Passed 1.8 L of urine since furosemide. Breathing easier, slept propped up. Weight 72.5 kg.", daysAgo(ctx, 2, "07:00"), "night", nurseNight.id);
  addNursingNote(ctx, encounter, "Seen on consultant ward round. Oxygen weaned to 1 L/min. Ate breakfast. Leg swelling reducing.", daysAgo(ctx, 1, "12:30"), "morning", nurseDay.id);
  addNursingNote(ctx, encounter, "Refused lisinopril this morning because of nausea; doctor informed. SpO2 96% on room air. Weight 71 kg.", daysAgo(ctx, 0, "11:15"), "morning", nurseDay.id);
}

// Young man with acute appendicitis: admitted last night, appendicectomy this afternoon.
function abdulrahman(ctx: SeedContext): void {
  const emergencyDoctor = staff(ctx, "Aisha");
  const surgeon = staff(ctx, "Yusuf");
  const nurse = staff(ctx, "Maryam");
  const start = daysAgo(ctx, 1, "21:10");
  let encounter = addEncounter(ctx, {
    patientId: STORY.ABDULRAHMAN, facilityId: FAC.ILR, practitionerId: emergencyDoctor.id, department: "emer", cls: "EMER", status: "in-progress",
    start, reason: "Right lower abdominal pain since morning", fee: "CONS-EMER",
    soap: {
      subjective: "Pain started around the navel this morning and moved to the right lower abdomen. Vomited twice. No appetite.",
      objective: "Temp 38.1 °C. Tender at McBurney's point with guarding. Rovsing's sign positive.",
      assessment: "Acute appendicitis.",
      plan: "Admit to surgical ward, nil by mouth, IV fluids and antibiotics. Surgical review. Request HMO pre-authorisation for appendicectomy.",
    },
  });
  addVitals(ctx, encounter, { systolic: 126, diastolic: 80, heartRate: 102, respiratoryRate: 20, temperature: 38.1, spo2: 98, weight: 70 }, addMinutesIso(start, 5), nurse.id);
  addCondition(ctx, encounter, "K35.8");
  const at = addMinutesIso(start, 25);
  addLabOrder(ctx, encounter, "6690-2", { stage: "authorised", at, value: 14.6, priority: "urgent" });
  addLabOrder(ctx, encounter, "770-8", { stage: "authorised", at, value: 84, priority: "urgent" });
  addLabOrder(ctx, encounter, "718-7", { stage: "authorised", at, value: 14.2, priority: "urgent" });
  addImagingOrder(ctx, encounter, "img-us-abd", { stage: "authorised", at, priority: "urgent", conclusion: "Non-compressible, dilated appendix (9 mm) with surrounding fluid. Features of acute appendicitis." });
  encounter = admit(ctx, encounter, "sw", addMinutesIso(start, 120), "Acute appendicitis for appendicectomy");
  chargeBedDays(ctx, encounter, 1);
  addPrescription(ctx, encounter, "drug-ceftriaxone", { quantity: 2, dose: "1 g", frequency: "Daily", durationDays: 2, dispensed: true, longTerm: true, at });
  addPrescription(ctx, encounter, "drug-metro-iv", { quantity: 3, dose: "500 mg", frequency: "8 hourly", durationDays: 1, dispensed: true, longTerm: true, at });
  addPrescription(ctx, encounter, "drug-ringers", { quantity: 3, dose: "1 bag", frequency: "8 hourly", durationDays: 1, dispensed: true, longTerm: true, at });
  addNursingNote(ctx, encounter, "Received on the ward. Nil by mouth. IV Ringer's lactate running. Pain score 6/10.", daysAgo(ctx, 1, "23:30"), "night", nurse.id);
  preAuth(ctx, encounter, "proc-appendicectomy", "K35.8", "approved", daysAgo(ctx, 0, "08:30"), "Approved. Emergency appendicectomy.");

  const coordinator = staff(ctx, "Patience");
  ctx.db.theatreBookings.push({
    id: nextId(ctx, "thb"),
    ...stamp(FAC.ILR, daysAgo(ctx, 0, "08:45"), coordinator.id),
    patientId: STORY.ABDULRAHMAN,
    encounterId: encounter.id,
    procedureId: "proc-appendicectomy",
    theatreName: "Theatre 1 (general)",
    scheduledStart: daysAgo(ctx, 0, "14:00"),
    durationMinutes: 90,
    team: [
      { practitionerId: surgeon.id, role: "surgeon" },
      { practitionerId: staff(ctx, "Kehinde").id, role: "assistant" },
      { practitionerId: staff(ctx, "Olumide").id, role: "anaesthetist" },
      { practitionerId: coordinator.id, role: "scrub-nurse" },
      { practitionerId: nurse.id, role: "circulating-nurse" },
    ],
    bookingStatus: "scheduled",
    preOpChecklist: [
      { label: "Consent for appendicectomy signed", done: true, doneBy: surgeon.id, doneAt: daysAgo(ctx, 0, "07:50") },
      { label: "Nil by mouth since admission", done: true, doneBy: nurse.id, doneAt: daysAgo(ctx, 0, "06:00") },
      { label: "HMO pre-authorisation approved", done: true, doneBy: coordinator.id, doneAt: daysAgo(ctx, 0, "10:10") },
      { label: "Anaesthetic review", done: true, doneBy: staff(ctx, "Olumide").id, doneAt: daysAgo(ctx, 0, "10:30") },
      { label: "Surgical site marked", done: false },
      { label: "Blood grouped and saved", done: false },
    ],
    postOpChecklist: [
      { label: "Swab and instrument count correct", done: false },
      { label: "Specimen sent for histology", done: false },
      { label: "Post-op orders written", done: false },
    ],
  });
}

// Sickle cell crisis in Lagos, self-paying, paid a deposit on admission.
function blessing(ctx: SeedContext): void {
  const doctor = staff(ctx, "Oluwaseun");
  const nurse = staff(ctx, "Blessing");
  const earlier = addEncounter(ctx, {
    patientId: STORY.BLESSING, facilityId: FAC.LAG, practitionerId: doctor.id, department: "gopd", status: "finished",
    start: daysAgo(ctx, 200, "10:00"), end: daysAgo(ctx, 200, "10:20"), reason: "Routine sickle cell clinic",
    soap: { subjective: "No crisis in 6 months.", objective: "Mild jaundice. Spleen not palpable.", assessment: "Sickle cell disease, stable.", plan: "Continue folic acid. Malaria prevention. Review in 6 months." },
  });
  addCondition(ctx, earlier, "D57.1");
  addPrescription(ctx, earlier, "drug-folic", { quantity: 30, frequency: "Daily", durationDays: 30, dispensed: true, at: daysAgo(ctx, 200, "10:15") });

  const start = daysAgo(ctx, 1, "06:30");
  let encounter = addEncounter(ctx, {
    patientId: STORY.BLESSING, facilityId: FAC.LAG, practitionerId: doctor.id, department: "emer", cls: "EMER", status: "in-progress",
    start, reason: "Severe pain in back and legs since last night", fee: "CONS-EMER",
    soap: {
      subjective: "Severe bone pain in back and both thighs since last night, 9/10. Took paracetamol at home, no relief.",
      objective: "Distressed. Temp 37.9 °C, HR 112, SpO2 94%. Pale, mildly jaundiced.",
      assessment: "Sickle cell vaso-occlusive crisis.",
      plan: "Admit. IV fluids, analgesia, oxygen, folic acid. Check Hb and white cell count.",
    },
  });
  addVitals(ctx, encounter, { systolic: 110, diastolic: 70, heartRate: 112, respiratoryRate: 22, temperature: 37.9, spo2: 94, weight: 52 }, addMinutesIso(start, 5), nurse.id);
  addCondition(ctx, encounter, "D57.0");
  const at = addMinutesIso(start, 20);
  addLabOrder(ctx, encounter, "718-7", { stage: "authorised", at, value: 6.9, priority: "urgent" });
  addLabOrder(ctx, encounter, "6690-2", { stage: "authorised", at, value: 13.2, priority: "urgent" });
  encounter = admit(ctx, encounter, "gw", addMinutesIso(start, 60), "Sickle cell crisis");
  chargeBedDays(ctx, encounter, 1);
  addPrescription(ctx, encounter, "drug-ns", { quantity: 4, dose: "1 bag", frequency: "6 hourly", durationDays: 1, dispensed: true, longTerm: true, at });
  const pentazocine = addPrescription(ctx, encounter, "drug-pentazocine", { quantity: 4, dose: "30 mg", frequency: "6 hourly", durationDays: 1, dispensed: true, longTerm: true, at });
  addPrescription(ctx, encounter, "drug-folic", { quantity: 30, frequency: "Daily", durationDays: 30, dispensed: true, longTerm: true, at });
  addMarEntries(ctx, encounter, pentazocine, [
    [daysAgo(ctx, 1, "07:30"), "given"],
    [daysAgo(ctx, 1, "13:30"), "given"],
    [daysAgo(ctx, 1, "19:30"), "given"],
    [daysAgo(ctx, 0, "01:30"), "given"],
    [daysAgo(ctx, 0, "07:30"), "given"],
    [daysAgo(ctx, 0, "13:30"), "due"],
  ], nurse.id);
  addNursingNote(ctx, encounter, "Admitted to general ward. IV line secured, normal saline running. Pain 9/10 at 07:00, 6/10 after pentazocine.", daysAgo(ctx, 1, "08:00"), "morning", nurse.id);
  addNursingNote(ctx, encounter, "Pain 4/10. Drinking well. SpO2 97% on air.", daysAgo(ctx, 0, "07:45"), "night", staff(ctx, "Temitope").id);
}

// Seen at Offa for malaria. Her details are used to demo the duplicate check at registration.
function yetunde(ctx: SeedContext): void {
  const doctor = staff(ctx, "Abdulwaheed");
  const encounter = addEncounter(ctx, {
    patientId: STORY.YETUNDE, facilityId: FAC.OFA, practitionerId: doctor.id, department: "gopd", status: "finished",
    start: daysAgo(ctx, 45, "09:20"), end: daysAgo(ctx, 45, "09:50"), reason: "Fever and joint pains",
    soap: { subjective: "Fever and joint pains for 2 days.", objective: "Temp 38.4 °C.", assessment: "Malaria.", plan: "Artemether-lumefantrine, paracetamol." },
  });
  addVitals(ctx, encounter, { temperature: 38.4, heartRate: 96, systolic: 120, diastolic: 76 }, daysAgo(ctx, 45, "09:10"), staff(ctx, "Kafayat").id);
  addLabOrder(ctx, encounter, "32700-7", { stage: "authorised", at: daysAgo(ctx, 45, "09:30"), value: "Seen +" });
  addCondition(ctx, encounter, "B54", { clinicalStatus: "resolved" });
  addPrescription(ctx, encounter, "drug-al", { quantity: 1, dose: "4 tablets", frequency: "BD for 3 days", durationDays: 3, dispensed: true, at: daysAgo(ctx, 45, "09:45") });
}

// Chronic kidney disease with a sulfa allergy. Booked today with the physician.
function musa(ctx: SeedContext): void {
  const doctor = staff(ctx, "Chinedu");
  const nurse = staffFor(ctx, FAC.ILR, "nurse");
  [120, 40].forEach((days, index) => {
    const encounter = addEncounter(ctx, {
      patientId: STORY.MUSA, facilityId: FAC.ILR, practitionerId: doctor.id, department: "med", status: "finished",
      start: daysAgo(ctx, days, "11:30"), end: daysAgo(ctx, days, "12:00"), reason: index === 0 ? "Swollen feet and tiredness" : "Kidney function review",
      fee: index === 0 ? "CONS-SPEC" : "CONS-FU",
      soap: {
        subjective: index === 0 ? "Feet swelling for a month, tired, passing less urine." : "Feels better. Feet less swollen.",
        objective: index === 0 ? "BP 158/96. Pitting pedal oedema." : "BP 142/88. Trace pedal oedema.",
        assessment: "Chronic kidney disease with hypertension.",
        plan: "Amlodipine and furosemide. Low-salt diet. Avoid NSAIDs and herbal remedies. Refer to nephrology clinic.",
      },
    });
    addVitals(ctx, encounter, { systolic: index === 0 ? 158 : 142, diastolic: index === 0 ? 96 : 88, heartRate: 78, weight: 81 }, daysAgo(ctx, days, "11:10"), nurse.id);
    if (index === 0) {
      addCondition(ctx, encounter, "N18.9");
      addCondition(ctx, encounter, "I10");
    }
    const at = daysAgo(ctx, days, "11:50");
    addLabOrder(ctx, encounter, "2160-0", { stage: "authorised", at, value: index === 0 ? 3.4 : 3.1 });
    addLabOrder(ctx, encounter, "3094-0", { stage: "authorised", at, value: index === 0 ? 52 : 46 });
    addLabOrder(ctx, encounter, "2823-3", { stage: "authorised", at, value: index === 0 ? 5.6 : 5.2 });
    addPrescription(ctx, encounter, "drug-amlodipine", { quantity: 30, frequency: "Daily", durationDays: 30, dispensed: true, longTerm: index === 1, at });
    addPrescription(ctx, encounter, "drug-furosemide", { quantity: 30, frequency: "Daily in the morning", durationDays: 30, dispensed: true, longTerm: index === 1, at });
  });
  addAppointment(ctx, {
    patientId: STORY.MUSA, facilityId: FAC.ILR, practitionerId: doctor.id, department: "med",
    start: daysAgo(ctx, 0, "12:00"), minutes: 30, status: "booked", reason: "Kidney function review",
  });
}
