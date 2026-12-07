/**
 * Maternity stories: the antenatal register, the labour ward and recent births.
 *
 *  Antenatal (risk level in brackets)
 *   - Fatimah, Ilorin, 38 weeks, anaemia and breech; caesarean tomorrow (moderate)
 *   - Ilorin, 24 weeks, first pregnancy (low)
 *   - Ilorin, 33 weeks, previous caesarean section, Td2 never given (moderate)
 *   - Ilorin, 41 weeks, past her due date (moderate)
 *   - Lagos, 35 weeks, BP 152/98 with protein 2+: pre-eclampsia (high)
 *   - Lagos, 20 weeks, HIV positive on PMTCT care (moderate)
 *   - Lagos, 28 weeks, severe anaemia (moderate)
 *   - Offa, 31 weeks, age 40, para 6, short: refer to hospital, missed a visit (high)
 *   - Offa, 16 weeks, booked last week (low)
 *  Labour ward
 *   - Ilorin: 6 cm after 5 hours of active labour, right of the alert line
 *   - Lagos: 8 cm, progressing well
 *  Births in the last fortnight (babies registered, birth vaccines recorded)
 *   - Ilorin: girl by normal delivery, 3 days ago
 *   - Lagos: twins by caesarean section, 5 days ago
 *   - Offa: small boy by normal delivery, 9 days ago; BCG not given (stock out)
 */
import type { AntenatalVisit, ID, LabourRecord, PartographEntry, Patient, Pregnancy, PregnancyHistory } from "@/lib/types";
import { addDays, addMinutesIso, lagosDate, lagosToIso } from "@/lib/utils/time";
import { eddFromLmp, nextContactDate } from "@/lib/utils/pregnancy";
import { clock, dateFromNow, nextId, stamp, type SeedContext } from "./context";
import { staffFor } from "./clinical-helpers";
import { FAC } from "./organisation";
import { addGeneratedPatient, STORY } from "./patients";
import { addDose, giveTdDoses, vaccinator } from "./immunisations";

const NO_HISTORY: PregnancyHistory = {
  previousCaesarean: false,
  previousStillbirthOrLoss: false,
  previousPostpartumHaemorrhage: false,
  multiplePregnancy: false,
  diabetes: false,
  chronicHypertension: false,
  hivPositive: false,
  sickleCellDisease: false,
};

type VisitOverride = Partial<Omit<AntenatalVisit, "id" | "pregnancyId" | "patientId" | "facilityId">>;

interface PregnancyPlan {
  patient: Patient;
  facilityId: ID;
  /** Gestation today, in days */
  gestationDays: number;
  gravida: number;
  parity: number;
  history?: Partial<PregnancyHistory>;
  /** Gestation (weeks) at each visit; the first is the booking */
  visitWeeks: number[];
  /** Changes to particular visits, by index; "last" = the latest visit */
  overrides?: Partial<Record<number | "last", VisitOverride>>;
  firstHb?: number;
  withTd2?: boolean;
}

/** A woman for a story: a generated patient of the right age at this facility. */
function mother(ctx: SeedContext, home: ID, age: number): Patient {
  const woman = addGeneratedPatient(ctx, { home, gender: "female", ageBand: "childbearing" });
  woman.birthDate = `${ctx.now.getUTCFullYear() - age}-${woman.birthDate.slice(5)}`;
  woman.maritalStatus = "married";
  // Each story shows its own risk factors, so no sickle cell disease by chance
  woman.genotype = ctx.rng.pick(["AA", "AA", "AS"] as const);
  return woman;
}

/** The pregnancy record, its antenatal visits and Td doses. */
function addPregnancy(ctx: SeedContext, plan: PregnancyPlan): Pregnancy {
  const { rng } = ctx;
  const today = dateFromNow(ctx, 0);
  const lmp = dateFromNow(ctx, -plan.gestationDays);
  const midwife = vaccinator(ctx, plan.facilityId);
  const bookedOn = addDays(lmp, plan.visitWeeks[0] * 7);
  const bookedAt = lagosToIso(bookedOn, "09:30");
  const pregnancy: Pregnancy = {
    id: nextId(ctx, "preg"),
    ...stamp(plan.facilityId, bookedAt, midwife.id),
    resourceType: "EpisodeOfCare",
    patientId: plan.patient.id,
    lmp,
    edd: eddFromLmp(lmp),
    gravida: plan.gravida,
    parity: plan.parity,
    history: { ...NO_HISTORY, sickleCellDisease: plan.patient.genotype === "SS", ...plan.history },
    bookedAt,
    bookedBy: midwife.id,
    episodeStatus: "active",
  };
  ctx.db.pregnancies.push(pregnancy);

  const baseWeight = rng.int(56, 78);
  const weeksSoFar = plan.visitWeeks.filter((w) => addDays(lmp, w * 7) <= today);
  weeksSoFar.forEach((weeks, i) => {
    const date = addDays(lmp, weeks * 7);
    const visitAt = lagosToIso(date, clock(rng.int(9, 12), rng.pick([0, 15, 30, 45])));
    const override = { ...(i === weeksSoFar.length - 1 ? plan.overrides?.last : undefined), ...plan.overrides?.[i] };
    ctx.db.antenatalVisits.push({
      id: nextId(ctx, "anc"),
      ...stamp(plan.facilityId, visitAt, midwife.id),
      resourceType: "AntenatalVisit",
      patientId: plan.patient.id,
      pregnancyId: pregnancy.id,
      visitAt,
      gestationWeeks: weeks,
      systolic: rng.int(106, 126),
      diastolic: rng.int(66, 82),
      weightKg: Math.round((baseWeight + weeks * 0.35) * 10) / 10,
      fundalHeightCm: weeks >= 20 ? weeks + rng.int(-1, 1) : undefined,
      fetalHeartRate: weeks >= 16 ? rng.int(132, 152) : undefined,
      presentation: weeks >= 34 ? "cephalic" : weeks >= 28 ? "not-sure" : undefined,
      proteinuria: "nil",
      oedema: false,
      haemoglobin: i === 0 ? (plan.firstHb ?? rng.int(110, 126) / 10) : undefined,
      vaginalBleeding: false,
      reducedFetalMovements: false,
      nextVisitDate: nextContactDate(lmp, visitAt),
      seenBy: midwife.id,
      ...override,
    });
  });
  giveTdDoses(ctx, plan.patient, bookedOn, plan.facilityId, plan.withTd2 ?? true);
  return pregnancy;
}

/** Partograph checks: [hours ago, cm, fetal heart, contractions in 10 minutes] */
function partograph(ctx: SeedContext, by: ID, checks: [number, number, number, number][]): PartographEntry[] {
  return checks.map(([hoursAgo, cm, fhr, contractions], i) => ({
    at: addMinutesIso(ctx.now, -hoursAgo * 60),
    dilatationCm: cm,
    fetalHeartRate: fhr,
    contractionsPer10Min: contractions,
    liquor: i === 0 ? "intact" : "clear",
    systolic: i % 2 === 0 ? ctx.rng.int(110, 128) : undefined,
    diastolic: i % 2 === 0 ? ctx.rng.int(70, 82) : undefined,
    recordedBy: by,
  }));
}

function addLabour(ctx: SeedContext, pregnancy: Pregnancy, entries: PartographEntry[], delivery?: LabourRecord["delivery"]): LabourRecord {
  const labour: LabourRecord = {
    id: nextId(ctx, "lbr"),
    ...stamp(pregnancy.facilityId, entries[0].at, entries[0].recordedBy),
    resourceType: "LabourRecord",
    patientId: pregnancy.patientId,
    pregnancyId: pregnancy.id,
    admittedAt: entries[0].at,
    activePhaseAt: entries.find((e) => e.dilatationCm >= 4)?.at,
    entries,
    labourStatus: delivery ? "delivered" : "in-labour",
    delivery,
  };
  ctx.db.labourRecords.push(labour);
  pregnancy.labourRecordId = labour.id;
  pregnancy.episodeStatus = delivery ? "delivered" : "in-labour";
  return labour;
}

/** A baby born in the story, registered on the day of birth, with birth doses. */
function newborn(ctx: SeedContext, mum: Patient, sex: "male" | "female", bornAt: string, facilityId: ID, skipBcg = false): Patient {
  const baby = addGeneratedPatient(ctx, { home: facilityId, gender: sex, ageBand: "child" });
  baby.name = { given: sex === "female" ? "Baby girl" : "Baby boy", family: mum.name.family };
  baby.birthDate = lagosDate(bornAt);
  baby.phone = mum.phone;
  baby.address = mum.address;
  baby.motherId = mum.id;
  baby.maritalStatus = "single";
  baby.allergies = [];
  baby.nextOfKin = { name: `${mum.name.given} ${mum.name.family}`, relationship: "Mother", phone: mum.phone };
  baby.createdAt = baby.updatedAt = bornAt;
  baby.mrns = baby.mrns.slice(0, 1).map((m) => ({ ...m, assignedAt: bornAt }));
  for (const c of ctx.db.consents) if (c.patientId === baby.id) c.givenAt = c.createdAt = c.updatedAt = bornAt;
  addDose(ctx, baby, "opv-0", baby.birthDate, facilityId);
  addDose(ctx, baby, "hepb-0", baby.birthDate, facilityId);
  if (skipBcg) addDose(ctx, baby, "bcg-1", baby.birthDate, facilityId, "BCG out of stock. Mother asked to come back next week");
  else addDose(ctx, baby, "bcg-1", addDays(baby.birthDate, 1), facilityId);
  return baby;
}

interface BirthPlan {
  home: ID;
  age: number;
  daysAgo: number;
  mode: NonNullable<LabourRecord["delivery"]>["mode"];
  babies: { sex: "male" | "female"; grams: number; apgar: [number, number] }[];
  loss: number;
  skipBcg?: boolean;
  note?: string;
}

export function seedMaternity(ctx: SeedContext): void {
  const { ILR, LAG, OFA } = FAC;
  const fatimah = ctx.db.patients.find((p) => p.id === STORY.FATIMAH)!;

  // ─── Antenatal register ───────────────────────────────────────────────
  addPregnancy(ctx, {
    patient: fatimah, facilityId: ILR, gestationDays: 38 * 7, gravida: 2, parity: 1, history: { heightCm: 163 },
    visitWeeks: [28, 32, 34, 36], firstHb: 9.8,
    overrides: {
      0: { systolic: 118, diastolic: 74, weightKg: 71, fundalHeightCm: 28, note: "Booking. Pale. Started haematinics and IPTp." },
      3: { systolic: 128, diastolic: 82, weightKg: 78, fundalHeightCm: 35, presentation: "breech", haemoglobin: 10.4, note: "Breech confirmed on scan. Elective caesarean section planned." },
    },
  });
  addPregnancy(ctx, { patient: mother(ctx, ILR, 24), facilityId: ILR, gestationDays: 24 * 7 + 2, gravida: 1, parity: 0, visitWeeks: [16, 20] });
  addPregnancy(ctx, {
    patient: mother(ctx, ILR, 31), facilityId: ILR, gestationDays: 33 * 7 + 4, gravida: 4, parity: 3, history: { previousCaesarean: true },
    visitWeeks: [14, 20, 26, 30], withTd2: false,
    overrides: { 0: { note: "One previous caesarean section (2023) for fetal distress. Counsel on trial of labour." } },
  });
  addPregnancy(ctx, { patient: mother(ctx, ILR, 28), facilityId: ILR, gestationDays: 41 * 7 + 1, gravida: 3, parity: 2, visitWeeks: [12, 20, 26, 30, 34, 36, 38, 40] });
  addPregnancy(ctx, {
    patient: mother(ctx, LAG, 29), facilityId: LAG, gestationDays: 35 * 7 + 1, gravida: 1, parity: 0, visitWeeks: [18, 26, 30, 35],
    overrides: { last: { systolic: 152, diastolic: 98, proteinuria: "2+", oedema: true, note: "Headache for two days. BP raised with protein. Admit for observation and plan delivery." } },
  });
  addPregnancy(ctx, {
    patient: mother(ctx, LAG, 33), facilityId: LAG, gestationDays: 20 * 7 + 3, gravida: 2, parity: 1, history: { hivPositive: true },
    visitWeeks: [12, 20], overrides: { 0: { note: "Known HIV positive, on antiretroviral therapy. Viral load requested. PMTCT counselling done." } },
  });
  addPregnancy(ctx, {
    patient: mother(ctx, LAG, 26), facilityId: LAG, gestationDays: 28 * 7, gravida: 2, parity: 1, visitWeeks: [16, 22, 28], firstHb: 9.4,
    overrides: { last: { haemoglobin: 6.8, note: "Very tired and breathless. Hb 6.8. Doctor to review for transfusion." } },
  });
  addPregnancy(ctx, {
    patient: mother(ctx, OFA, 40), facilityId: OFA, gestationDays: 31 * 7 + 2, gravida: 7, parity: 6, history: { heightCm: 148, previousPostpartumHaemorrhage: true },
    visitWeeks: [20, 26], overrides: { 0: { note: "Sixth birth was at home with heavy bleeding afterwards. Advised to deliver in hospital." } },
  });
  addPregnancy(ctx, { patient: mother(ctx, OFA, 22), facilityId: OFA, gestationDays: 16 * 7 + 1, gravida: 2, parity: 1, visitWeeks: [15] });

  // ─── Labour ward ──────────────────────────────────────────────────────
  const slow = addPregnancy(ctx, { patient: mother(ctx, ILR, 27), facilityId: ILR, gestationDays: 39 * 7 + 3, gravida: 1, parity: 0, visitWeeks: [14, 20, 26, 30, 34, 36, 38] });
  // Active from 5 hours ago at 4 cm; an hour ago only 6 cm, so 2 cm right of the alert line
  addLabour(ctx, slow, partograph(ctx, vaccinator(ctx, ILR).id, [[6, 3, 140, 2], [5, 4, 138, 3], [3, 5, 142, 3], [1, 6, 134, 4]]));
  const quick = addPregnancy(ctx, { patient: mother(ctx, LAG, 30), facilityId: LAG, gestationDays: 40 * 7, gravida: 3, parity: 2, visitWeeks: [16, 24, 30, 34, 36, 38] });
  addLabour(ctx, quick, partograph(ctx, vaccinator(ctx, LAG).id, [[3, 5, 144, 3], [1.5, 7, 140, 4], [0.5, 8, 146, 4]]));

  // ─── Recent births ────────────────────────────────────────────────────
  const births: BirthPlan[] = [
    { home: ILR, age: 25, daysAgo: 3, mode: "spontaneous-vaginal", babies: [{ sex: "female", grams: 3100, apgar: [8, 9] }], loss: 300 },
    { home: LAG, age: 34, daysAgo: 5, mode: "caesarean", babies: [{ sex: "female", grams: 2300, apgar: [7, 9] }, { sex: "male", grams: 2500, apgar: [8, 9] }], loss: 800, note: "Twins. Caesarean section for breech first twin." },
    { home: OFA, age: 20, daysAgo: 9, mode: "spontaneous-vaginal", babies: [{ sex: "male", grams: 2400, apgar: [7, 9] }], loss: 350, skipBcg: true, note: "Low birth weight. Kangaroo mother care taught." },
  ];
  for (const b of births) {
    const mum = mother(ctx, b.home, b.age);
    const bornAt = addMinutesIso(ctx.now, -b.daysAgo * 1440 - ctx.rng.int(60, 600));
    const midwife = vaccinator(ctx, b.home).id;
    // Born at 39 weeks, so the LMP is 273 days before the birth
    const pregnancy = addPregnancy(ctx, { patient: mum, facilityId: b.home, gestationDays: 273 + b.daysAgo, gravida: 2, parity: 1, history: { multiplePregnancy: b.babies.length > 1 }, visitWeeks: [16, 24, 30, 34, 36, 38] });
    const babies = b.babies.map((x) => ({
      sex: x.sex, weightGrams: x.grams, apgar1: x.apgar[0], apgar5: x.apgar[1], outcome: "live-birth" as const,
      patientId: newborn(ctx, mum, x.sex, bornAt, b.home, b.skipBcg).id,
    }));
    const before = (hours: number) => addMinutesIso(bornAt, -hours * 60);
    addLabour(
      ctx,
      pregnancy,
      [
        { at: before(7), dilatationCm: 4, fetalHeartRate: 140, contractionsPer10Min: 3, liquor: "intact", recordedBy: midwife },
        { at: before(3), dilatationCm: 8, fetalHeartRate: 138, contractionsPer10Min: 4, liquor: "clear", recordedBy: midwife },
      ],
      {
        at: bornAt, mode: b.mode, bloodLossMl: b.loss, perineum: b.mode === "caesarean" ? "not-applicable" : "first-degree-tear", babies,
        deliveredBy: b.mode === "caesarean" ? staffFor(ctx, b.home, "doctor").id : midwife, note: b.note,
      },
    );
  }
}
