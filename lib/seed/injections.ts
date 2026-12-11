/**
 * Clinic injection courses: five patients who come back for injections, each
 * showing a different moment in a course (due today, given late, missed,
 * coming up). Fixed choices, no random numbers, so other seeded records stay
 * the same. Also gives the course drugs a fixed stock.
 */
import type { Drug, ID, InjectionSite, MedicationRequest, Patient, Practitioner } from "@/lib/types";
import { COURSE_DRUGS, drugCoding } from "@/lib/codes/atc";
import { pad } from "@/lib/utils/ids";
import { addDays, ageInYears } from "@/lib/utils/time";
import { courseDates, everyLabel } from "@/lib/data/injection-schedule";
import { daysAgo, dateFromNow, stamp, type SeedContext } from "./context";
import { staffFor, staffList } from "./clinical-helpers";
import { addBatch } from "./operations";
import { FAC } from "./organisation";
import { STORY } from "./patients";

interface CourseSeed {
  patient: Patient;
  facilityId: ID;
  drugId: string;
  dose: string;
  doses: number;
  everyDays: number;
  /** Days ago the first dose was due (negative = in the future) */
  firstDueDaysAgo: number;
  /** How many doses were given, and how late each was (days) */
  given: number;
  late?: Record<number, number>;
  sites: InjectionSite[];
  prescriber: Practitioner;
  nurses: Practitioner[];
  instructions: string;
}

export function seedInjectionCourses(ctx: SeedContext): void {
  // Fixed stock of the course drugs at the two hospitals
  for (const facilityId of [FAC.ILR, FAC.LAG]) {
    const store = staffFor(ctx, facilityId, "store-officer");
    for (const drug of COURSE_DRUGS) addBatch(ctx, facilityId, "drug", drug.id, drug.reorderLevel * 3, Math.round(drug.priceKobo * 0.65), dateFromNow(ctx, 300), 30, store.id);
  }

  const today = dateFromNow(ctx, 0);
  const used = new Set<ID>(Object.values(STORY));
  const admitted = new Set(ctx.db.encounters.filter((e) => e.hospitalisation && !e.hospitalisation.dischargedAt).map((e) => e.patientId));
  /** The first patient at a facility who fits, and is not in another story or on a ward. */
  const pick = (facilityId: ID, fits: (p: Patient) => boolean): Patient | undefined => {
    const found = ctx.db.patients.find((p) => !used.has(p.id) && !admitted.has(p.id) && !p.deceased && p.mrns.some((m) => m.facilityId === facilityId) && fits(p));
    if (found) used.add(found.id);
    return found;
  };
  const adult = (p: Patient) => ageInYears(p.birthDate, ctx.now) >= 18;
  const musa = ctx.db.patients.find((p) => p.id === STORY.MUSA)!;
  const ilrDoctor = ctx.db.practitioners.find((p) => p.role === "doctor" && p.demoAccount)!;
  const physician = ctx.db.practitioners.find((p) => p.role === "specialist" && p.specialty === "Internal medicine") ?? ilrDoctor;
  const ilrNurses = staffList(ctx, FAC.ILR, "nurse");
  const lagNurses = staffList(ctx, FAC.LAG, "nurse");
  const lagDoctor = staffFor(ctx, FAC.LAG, "doctor");

  const typhoid = pick(FAC.ILR, (p) => adult(p) && p.gender === "male");
  const contraception = pick(FAC.ILR, (p) => p.gender === "female" && ageInYears(p.birthDate, ctx.now) >= 20 && ageInYears(p.birthDate, ctx.now) <= 40 && !ctx.db.pregnancies.some((g) => g.patientId === p.id));
  const rheumatic = pick(FAC.ILR, (p) => ageInYears(p.birthDate, ctx.now) >= 12 && ageInYears(p.birthDate, ctx.now) <= 35);
  const b12 = pick(FAC.LAG, adult);

  const courses: (CourseSeed | false)[] = [
    // Weekly epoetin for kidney anaemia: dose 4 given 2 days late, dose 7 due today
    { patient: musa, facilityId: FAC.ILR, drugId: "drug-epoetin", dose: "4000 IU", doses: 12, everyDays: 7, firstDueDaysAgo: 42, given: 6, late: { 4: 2 }, sites: ["abdomen", "left-thigh", "right-thigh"], prescriber: physician, nurses: ilrNurses, instructions: "For anaemia of chronic kidney disease. Check haemoglobin every 4 weeks." },
    // Typhoid: ceftriaxone daily for 5 days, dose 3 due today
    !!typhoid && { patient: typhoid, facilityId: FAC.ILR, drugId: "drug-ceftriaxone", dose: "1 g", doses: 5, everyDays: 1, firstDueDaysAgo: 2, given: 2, sites: ["left-arm-vein", "right-arm-vein"], prescriber: ilrDoctor, nurses: ilrNurses, instructions: "Typhoid fever. Slow IV over 3 minutes." },
    // Contraception every 12 weeks: next dose in 4 days
    !!contraception && { patient: contraception, facilityId: FAC.ILR, drugId: "drug-medroxyprogesterone", dose: "150 mg", doses: 4, everyDays: 84, firstDueDaysAgo: 80, given: 1, sites: ["left-gluteal"], prescriber: ilrDoctor, nurses: ilrNurses, instructions: "Family planning. Deep IM, do not rub the site." },
    // Rheumatic heart disease prophylaxis every 4 weeks: dose 3 missed 4 days ago
    !!rheumatic && { patient: rheumatic, facilityId: FAC.ILR, drugId: "drug-benzathine-penicillin", dose: "2.4 MU", doses: 6, everyDays: 28, firstDueDaysAgo: 60, given: 2, sites: ["right-gluteal", "left-gluteal"], prescriber: physician, nurses: ilrNurses, instructions: "Secondary prophylaxis for rheumatic heart disease. Ask about penicillin allergy each time." },
    // Vitamin B12 every 3 months in Lagos: dose 2 due today
    !!b12 && lagNurses.length > 0 && { patient: b12, facilityId: FAC.LAG, drugId: "drug-hydroxocobalamin", dose: "1 mg", doses: 4, everyDays: 90, firstDueDaysAgo: 90, given: 1, sites: ["right-deltoid"], prescriber: lagDoctor, nurses: lagNurses, instructions: "Vitamin B12 deficiency. Maintenance dose." },
  ];

  courses.forEach((c, index) => {
    if (!c) return;
    const drug = ctx.db.drugs.find((d) => d.id === c.drugId) as Drug;
    const firstDate = addDays(today, -c.firstDueDaysAgo);
    const authoredAt = daysAgo(ctx, c.firstDueDaysAgo + 1, "11:20");
    const course = { doses: c.doses, everyDays: c.everyDays, firstDate };
    const rx: MedicationRequest = {
      id: `mr-inj-${pad(index + 1, 3)}`,
      resourceType: "MedicationRequest",
      ...stamp(c.facilityId, authoredAt, c.prescriber.id),
      patientId: c.patient.id,
      drugId: drug.id,
      medication: drugCoding(drug),
      genericName: drug.genericName,
      strength: drug.strength,
      form: drug.form,
      route: drug.route,
      frequency: `${everyLabel(c.everyDays)} at the clinic`,
      dose: c.dose,
      durationDays: (c.doses - 1) * c.everyDays + 1,
      quantity: c.doses,
      instructions: c.instructions,
      requestStatus: "active",
      dispenseStatus: "dispensed",
      requesterId: c.prescriber.id,
      authoredAt,
      injectionCourse: course,
    };
    ctx.db.medicationRequests.push(rx);
    courseDates(course).forEach((date, i) => {
      const n = i + 1;
      const given = n <= c.given;
      const lateDays = c.late?.[n] ?? 0;
      const nurse = c.nurses[i % c.nurses.length];
      // Given mid-morning on the day it was due (or the day they came, if late)
      const daysBack = Math.round((Date.parse(today) - Date.parse(date)) / 86_400_000) - lateDays;
      const givenAt = daysAgo(ctx, daysBack, "09:40");
      ctx.db.injectionDoses.push({
        id: `inj-${pad(ctx.db.injectionDoses.length + 1, 4)}`,
        resourceType: "MedicationAdministration",
        ...stamp(c.facilityId, authoredAt, c.prescriber.id),
        ...(given ? { updatedAt: givenAt, updatedBy: nurse.id } : {}),
        patientId: c.patient.id,
        medicationRequestId: rx.id,
        doseNumber: n,
        scheduledDate: date,
        doseStatus: given ? "given" : "scheduled",
        ...(given ? { givenAt, givenBy: nurse.id, site: c.sites[i % c.sites.length], note: lateDays ? `Given ${lateDays} days late: patient travelled` : undefined } : {}),
      });
    });
  });
}
