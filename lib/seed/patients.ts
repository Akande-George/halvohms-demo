/**
 * 44 patients: 10 hand-written "story" patients the demo scripts can rely on,
 * plus 34 generated ones. Each has one group-wide MPI id and an MRN at every
 * facility that has seen them, insurance cover for most, and consent records.
 */
import type {
  AllergyIntolerance,
  ConsentPurpose,
  Gender,
  ID,
  Patient,
} from "@/lib/types";
import { pad } from "@/lib/utils/ids";
import { addDaysIso } from "@/lib/utils/time";
import {
  daysAgo,
  nextId,
  nextNumber,
  nigerianPhone,
  stamp,
  type SeedContext,
} from "./context";
import {
  ADDRESSES,
  EMPLOYERS,
  FAMILY_NAMES,
  FEMALE_GIVEN,
  MALE_GIVEN,
  MIDDLE_NAMES,
  NEXT_OF_KIN_RELATIONS,
  OCCUPATIONS,
} from "./names";
import { FAC } from "./organisation";
import { PAYER } from "./insurance";

/** Story patients other seed files refer to by name. */
export const STORY = {
  FATIMAH: "pat-0001", // pregnant, booked for caesarean section, low Hb (Ilorin, Harmattan Gold)
  TAJUDEEN: "pat-0002", // hypertension and diabetes follow-up (Ilorin, NHIA)
  EMEKA: "pat-0003", // malaria in Lagos, prescription waiting at pharmacy (Lagoon Corporate)
  KEMI: "pat-0004", // penicillin allergy, seen in Lagos and Ilorin (two MRNs)
  IBRAHIM: "pat-0005", // child with malaria and anaemia at Offa, referred to Ilorin
  GRACE: "pat-0006", // heart failure, admitted to female medical ward (Ilorin)
  ABDULRAHMAN: "pat-0007", // appendicitis, admitted, theatre today (Sahel Care)
  BLESSING: "pat-0008", // sickle cell crisis, admitted in Lagos
  YETUNDE: "pat-0009", // used to demo the duplicate warning at registration (Offa)
  MUSA: "pat-0010", // chronic kidney disease, sulfa allergy (Ilorin, NHIA)
} as const;

const PLAN_BY_PAYER: Record<ID, ID[]> = {
  [PAYER.NHIA]: ["plan-nhia-formal"],
  [PAYER.HARMATTAN]: ["plan-hhm-bronze", "plan-hhm-gold"],
  [PAYER.ZUMA]: ["plan-zrh-standard"],
  [PAYER.SAHEL]: ["plan-sch-plus"],
  [PAYER.LAGOON]: ["plan-lsh-corporate", "plan-lsh-basic"],
  [PAYER.KWARA]: ["plan-kchs-community"],
};

/** Which payers patients at each facility tend to use. */
const PAYERS_NEAR: Record<ID, ID[]> = {
  [FAC.ILR]: [
    PAYER.NHIA,
    PAYER.HARMATTAN,
    PAYER.SAHEL,
    PAYER.KWARA,
    PAYER.ZUMA,
  ],
  [FAC.LAG]: [PAYER.LAGOON, PAYER.ZUMA, PAYER.HARMATTAN, PAYER.NHIA],
  [FAC.OFA]: [PAYER.KWARA, PAYER.NHIA],
};

const FACILITY_CITY: Record<ID, keyof typeof ADDRESSES> = {
  [FAC.ILR]: "ilorin",
  [FAC.LAG]: "lagos",
  [FAC.OFA]: "offa",
};
const MRN_PREFIX: Record<ID, string> = {
  [FAC.ILR]: "ILR",
  [FAC.LAG]: "LAG",
  [FAC.OFA]: "OFA",
};
/** MRN numbering starts high so the hospitals look established. */
const MRN_START: Record<ID, number> = {
  [FAC.ILR]: 18_200,
  [FAC.LAG]: 4_100,
  [FAC.OFA]: 900,
};

type AllergyPlan = Pick<
  AllergyIntolerance,
  "substance" | "atcCode" | "reaction" | "severity"
>;

const PENICILLIN: AllergyPlan = {
  substance: "Penicillins",
  atcCode: "J01C",
  reaction: "Generalised rash and lip swelling",
  severity: "severe",
};
const SULFA: AllergyPlan = {
  substance: "Sulfonamides (sulfa drugs)",
  atcCode: "J01E",
  reaction: "Itchy rash",
  severity: "moderate",
};
const NSAID: AllergyPlan = {
  substance: "NSAIDs",
  atcCode: "M01A",
  reaction: "Wheezing",
  severity: "moderate",
};
const PEANUT: AllergyPlan = {
  substance: "Groundnuts",
  reaction: "Hives",
  severity: "mild",
};

interface PatientPlan {
  given: string;
  middle?: string;
  family: string;
  gender: Gender;
  birthDate: string;
  /** First facility registered them; others add MRNs later */
  facilities: ID[];
  payerId?: ID;
  planId?: ID;
  relationship?: "self" | "spouse" | "child";
  allergies?: AllergyPlan[];
  genotype?: Patient["genotype"];
  bloodGroup?: Patient["bloodGroup"];
  occupation?: string;
  maritalStatus?: Patient["maritalStatus"];
  registeredDaysAgo?: number;
}

const STORY_PLANS: PatientPlan[] = [
  {
    given: "Fatimah",
    middle: "Adebola",
    family: "Abubakar",
    gender: "female",
    birthDate: "1993-03-14",
    facilities: [FAC.ILR],
    payerId: PAYER.HARMATTAN,
    planId: "plan-hhm-gold",
    genotype: "AS",
    bloodGroup: "O+",
    occupation: "Banker",
    maritalStatus: "married",
    registeredDaysAgo: 210,
  },
  {
    given: "Tajudeen",
    middle: "Abiodun",
    family: "Lawal",
    gender: "male",
    birthDate: "1962-08-02",
    facilities: [FAC.ILR],
    payerId: PAYER.NHIA,
    planId: "plan-nhia-formal",
    genotype: "AA",
    bloodGroup: "B+",
    occupation: "Retiree",
    maritalStatus: "married",
    registeredDaysAgo: 900,
  },
  {
    given: "Chukwuemeka",
    family: "Obi",
    gender: "male",
    birthDate: "1988-11-21",
    facilities: [FAC.LAG],
    payerId: PAYER.LAGOON,
    planId: "plan-lsh-corporate",
    genotype: "AA",
    bloodGroup: "A+",
    occupation: "Software developer",
    maritalStatus: "single",
    registeredDaysAgo: 120,
  },
  {
    given: "Oluwakemi",
    family: "Adebayo",
    gender: "female",
    birthDate: "1979-05-30",
    facilities: [FAC.LAG, FAC.ILR],
    payerId: PAYER.ZUMA,
    planId: "plan-zrh-standard",
    allergies: [PENICILLIN],
    genotype: "AA",
    bloodGroup: "O-",
    occupation: "Accountant",
    maritalStatus: "married",
    registeredDaysAgo: 400,
  },
  {
    given: "Ibrahim",
    family: "Musa",
    gender: "male",
    birthDate: "2018-06-09",
    facilities: [FAC.OFA, FAC.ILR],
    payerId: PAYER.KWARA,
    planId: "plan-kchs-community",
    relationship: "child",
    genotype: "AS",
    occupation: "Pupil",
    maritalStatus: "single",
    registeredDaysAgo: 60,
  },
  {
    given: "Grace",
    family: "Okonkwo",
    gender: "female",
    birthDate: "1953-01-17",
    facilities: [FAC.ILR],
    payerId: PAYER.NHIA,
    planId: "plan-nhia-formal",
    allergies: [NSAID],
    genotype: "AA",
    bloodGroup: "A+",
    occupation: "Retiree",
    maritalStatus: "widowed",
    registeredDaysAgo: 700,
  },
  {
    given: "Abdulrahman",
    family: "Saliu",
    gender: "male",
    birthDate: "1999-09-12",
    facilities: [FAC.ILR],
    payerId: PAYER.SAHEL,
    planId: "plan-sch-plus",
    genotype: "AA",
    bloodGroup: "B+",
    occupation: "Engineer",
    maritalStatus: "single",
    registeredDaysAgo: 30,
  },
  {
    given: "Blessing",
    family: "Johnson",
    gender: "female",
    birthDate: "2001-04-04",
    facilities: [FAC.LAG],
    genotype: "SS",
    bloodGroup: "O+",
    occupation: "Student",
    maritalStatus: "single",
    registeredDaysAgo: 500,
  },
  {
    given: "Yetunde",
    family: "Ogunleye",
    gender: "female",
    birthDate: "1985-12-25",
    facilities: [FAC.OFA],
    payerId: PAYER.KWARA,
    planId: "plan-kchs-community",
    genotype: "AA",
    bloodGroup: "B-",
    occupation: "Trader",
    maritalStatus: "married",
    registeredDaysAgo: 365,
  },
  {
    given: "Musa",
    family: "Danjuma",
    gender: "male",
    birthDate: "1970-02-11",
    facilities: [FAC.ILR],
    payerId: PAYER.NHIA,
    planId: "plan-nhia-formal",
    allergies: [SULFA],
    genotype: "AA",
    bloodGroup: "AB+",
    occupation: "Civil servant",
    maritalStatus: "married",
    registeredDaysAgo: 600,
  },
];

/** Optional limits for a generated patient, used to fill ward beds sensibly. */
export interface PlanLimits {
  home?: ID;
  gender?: Gender;
  /** "child" = 1–14 years, "adult" = 18–82, "childbearing" = 19–42 */
  ageBand?: "child" | "adult" | "childbearing";
}

function generatedPlan(ctx: SeedContext, limits: PlanLimits = {}): PatientPlan {
  const { rng } = ctx;
  const gender: Gender = limits.gender ?? (rng.chance(0.5) ? "female" : "male");
  const roll = rng.next();
  const home =
    limits.home ?? (roll < 0.5 ? FAC.ILR : roll < 0.85 ? FAC.LAG : FAC.OFA);
  // Some Kwara patients have been seen at both Ilorin and Offa
  const facilities =
    home === FAC.OFA && rng.chance(0.3) ? [FAC.OFA, FAC.ILR] : [home];
  const age =
    limits.ageBand === "child"
      ? rng.int(1, 14)
      : limits.ageBand === "childbearing"
        ? rng.int(19, 42)
        : limits.ageBand === "adult"
          ? rng.int(18, 82)
          : rng.chance(0.15)
            ? rng.int(1, 15)
            : rng.int(18, 82);
  const birthYear = ctx.now.getUTCFullYear() - age;
  const insured = rng.chance(0.65);
  const payerId = insured ? rng.pick(PAYERS_NEAR[home]) : undefined;
  const allergyRoll = rng.next();
  return {
    given: rng.pick(gender === "female" ? FEMALE_GIVEN : MALE_GIVEN),
    middle: rng.chance(0.4) ? rng.pick(MIDDLE_NAMES) : undefined,
    family: rng.pick(FAMILY_NAMES),
    gender,
    birthDate: `${birthYear}-${pad(rng.int(1, 12), 2)}-${pad(rng.int(1, 28), 2)}`,
    facilities,
    payerId,
    planId: payerId ? rng.pick(PLAN_BY_PAYER[payerId]) : undefined,
    relationship: age < 18 ? "child" : rng.chance(0.2) ? "spouse" : "self",
    allergies:
      allergyRoll < 0.08
        ? [PENICILLIN]
        : allergyRoll < 0.12
          ? [SULFA]
          : allergyRoll < 0.15
            ? [PEANUT]
            : [],
    genotype: rng.pick(["AA", "AA", "AA", "AS", "AS", "AC", "SS"] as const),
    bloodGroup: rng.pick(["O+", "O+", "O+", "A+", "B+", "AB+", "O-"] as const),
    occupation:
      age < 18 ? "Student" : age > 65 ? "Retiree" : rng.pick(OCCUPATIONS),
    maritalStatus:
      age < 25
        ? "single"
        : rng.pick([
            "married",
            "married",
            "single",
            "widowed",
            "divorced",
          ] as const),
    registeredDaysAgo: rng.int(20, 1000),
  };
}

function relationshipLetter(relationship: PatientPlan["relationship"]): string {
  return relationship === "spouse" ? "B" : relationship === "child" ? "C" : "A";
}

export function seedPatients(ctx: SeedContext): void {
  const plans = [...STORY_PLANS];
  while (plans.length < 44) plans.push(generatedPlan(ctx));
  plans.forEach((plan, index) => pushPatient(ctx, plan, index));
}

/**
 * One more generated patient, e.g. someone already on a ward when the demo
 * opens. Returns the new patient.
 */
export function addGeneratedPatient(
  ctx: SeedContext,
  limits: PlanLimits,
): Patient {
  const index = ctx.db.patients.length;
  pushPatient(ctx, generatedPlan(ctx, limits), index);
  return ctx.db.patients[index];
}

/** Create the patient, their insurance cover and consent records from a plan. */
function pushPatient(ctx: SeedContext, plan: PatientPlan, index: number): void {
  const { rng } = ctx;
  {
    const id = `pat-${pad(index + 1, 4)}`;
    const home = plan.facilities[0];
    const registeredAt = daysAgo(ctx, plan.registeredDaysAgo ?? 100, "10:00");
    const city = ADDRESSES[FACILITY_CITY[home]];
    const street = rng.pick(city.streets);
    const phone = nigerianPhone(rng);

    const patient: Patient = {
      id,
      resourceType: "Patient",
      ...stamp(home, registeredAt),
      mpiId: `${ctx.profile.code}-${pad(100_000 + index * 7 + 3, 7)}`,
      mrns: plan.facilities.map((facilityId, i) => ({
        facilityId,
        mrn: `${MRN_PREFIX[facilityId]}-${pad(MRN_START[facilityId] + nextNumber(ctx, `mrn-${facilityId}`), 6)}`,
        // Second facility MRNs were added later, on referral or a visit
        assignedAt: i === 0 ? registeredAt : addDaysIso(registeredAt, 15),
      })),
      name: { given: plan.given, middle: plan.middle, family: plan.family },
      gender: plan.gender,
      birthDate: plan.birthDate,
      phone,
      email: rng.chance(0.4)
        ? `${plan.given}.${plan.family}${rng.int(1, 99)}@mail.example`.toLowerCase()
        : undefined,
      nin: rng.chance(0.7)
        ? String(rng.int(10_000_000_000, 99_999_999_999))
        : undefined,
      address: {
        line: `${rng.int(1, 60)} ${street.line}`,
        city: city.city,
        lga: street.lga,
        state: city.state,
        country: "NG",
      },
      maritalStatus: plan.maritalStatus ?? "unknown",
      occupation: plan.occupation,
      bloodGroup: plan.bloodGroup,
      genotype: plan.genotype,
      allergies: (plan.allergies ?? []).map((a) => ({
        ...a,
        id: nextId(ctx, "alg"),
        recordedAt: registeredAt,
      })),
      nextOfKin: {
        name: `${rng.pick([...MALE_GIVEN, ...FEMALE_GIVEN])} ${plan.family}`,
        relationship:
          plan.relationship === "child"
            ? rng.pick(["Mother", "Father"])
            : rng.pick(NEXT_OF_KIN_RELATIONS),
        phone: nigerianPhone(rng),
      },
      active: true,
    };
    ctx.db.patients.push(patient);

    // Insurance cover
    if (plan.payerId && plan.planId) {
      const payer = ctx.db.payers.find((p) => p.id === plan.payerId)!;
      ctx.db.coverages.push({
        id: `cov-${pad(index + 1, 4)}`,
        resourceType: "Coverage",
        ...stamp(null, registeredAt),
        patientId: id,
        payerId: plan.payerId,
        planId: plan.planId,
        enrolleeId: `${payer.code}/${pad(rng.int(100_000, 9_999_999), 7)}/${relationshipLetter(plan.relationship)}`,
        relationship: plan.relationship ?? "self",
        employer: payer.payerType === "hmo" ? rng.pick(EMPLOYERS) : undefined,
        periodStart: `${ctx.now.getUTCFullYear()}-01-01`,
        periodEnd: `${ctx.now.getUTCFullYear()}-12-31`,
        coverageStatus: "active",
        usedKobo: 0,
      });
    }

    // Consent records (Nigeria Data Protection Act 2023)
    const consent = (purpose: ConsentPurpose, withdrawn = false) => {
      ctx.db.consents.push({
        id: nextId(ctx, "cns"),
        resourceType: "Consent",
        ...stamp(home, registeredAt),
        patientId: id,
        purpose,
        consentStatus: withdrawn ? "withdrawn" : "active",
        method: rng.chance(0.7) ? "written" : "digital",
        givenAt: registeredAt,
        withdrawnAt: withdrawn ? addDaysIso(registeredAt, 40) : undefined,
      });
    };
    consent("treatment");
    if (plan.payerId) consent("share-with-hmo");
    if (plan.facilities.length > 1 || rng.chance(0.5))
      consent("share-across-facilities");
    if (rng.chance(0.6)) consent("sms-reminders", rng.chance(0.1));
    if (rng.chance(0.1)) consent("research");
  }
}
