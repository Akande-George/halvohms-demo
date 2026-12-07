/**
 * Immunisation histories for every child in the seed, plus five infants of
 * different ages, so the immunisation clinic has doses due and overdue:
 *  - a 7-week-old due for the 6-week doses;
 *  - a 4-month-old who missed the 10-week doses (overdue);
 *  - a 9-month-old due for measles, yellow fever and Men A;
 *  - a 15-month-old due for measles 2;
 *  - a 2-year-old who never had Penta 3 (overdue).
 * Older children have a completed card; some girls aged 9 to 14 still need HPV.
 */
import type { ID, Patient, Practitioner } from "@/lib/types";
import { findVaccine, NPI_SCHEDULE, vaccineCoding } from "@/lib/codes/vaccines";
import { addDays, ageInYears, lagosToIso } from "@/lib/utils/time";
import { clock, dateFromNow, nextId, stamp, type SeedContext } from "./context";
import { staffFor } from "./clinical-helpers";
import { FAC } from "./organisation";
import { addGeneratedPatient, STORY } from "./patients";

/** The midwife or nurse who gives vaccines at each facility */
export function vaccinator(ctx: SeedContext, facilityId: ID): Practitioner {
  const midwife = ctx.db.practitioners.find((p) => p.role === "nurse" && p.facilityIds.includes(facilityId) && /midwife/i.test(p.title));
  return midwife ?? staffFor(ctx, facilityId, "nurse");
}

/** A batch number that looks like the one printed on the vial, e.g. "PEN4821B" */
function lotNumber(ctx: SeedContext, short: string): string {
  return `${short.replace(/\W/g, "").slice(0, 3).toUpperCase()}${ctx.rng.int(1000, 9999)}${ctx.rng.pick(["A", "B", "C"])}`;
}

/** Record one dose on a date. `notGiven` saves a "not done" entry with that reason instead. */
export function addDose(ctx: SeedContext, patient: Patient, scheduleDoseId: string, date: string, facilityId: ID, notGiven?: string): void {
  const dose = NPI_SCHEDULE.find((d) => d.id === scheduleDoseId)!;
  const vaccine = findVaccine(dose.vaccineId)!;
  const by = vaccinator(ctx, facilityId);
  const at = lagosToIso(date, clock(ctx.rng.int(9, 13), ctx.rng.pick([5, 20, 35, 50])));
  ctx.db.immunizations.push({
    id: nextId(ctx, "imm"),
    ...stamp(facilityId, at, by.id),
    resourceType: "Immunization",
    patientId: patient.id,
    vaccineCode: vaccineCoding(vaccine),
    scheduleDoseId,
    immunizationStatus: notGiven ? "not-done" : "completed",
    statusReason: notGiven,
    occurrenceAt: at,
    lotNumber: notGiven ? undefined : lotNumber(ctx, vaccine.short),
    expirationDate: notGiven ? undefined : addDays(date, ctx.rng.int(120, 400)),
    site: notGiven ? undefined : vaccine.site,
    route: notGiven ? undefined : vaccine.route,
    doseQuantity: notGiven ? undefined : vaccine.dose,
    performerId: by.id,
  });
}

/**
 * Give a child every routine dose due up to `upToAgeDays`, each a few days
 * after its due date (never after today), except the doses in `skip`.
 */
export function giveChildDoses(ctx: SeedContext, patient: Patient, upToAgeDays: number, skip: string[] = []): void {
  const today = dateFromNow(ctx, 0);
  const facilityId = patient.mrns[0].facilityId;
  for (const dose of NPI_SCHEDULE) {
    if (dose.group !== "child" || dose.dueAgeDays > upToAgeDays || skip.includes(dose.id)) continue;
    // Birth doses on the day of birth or the next; later doses within a week of being due
    const delay = dose.dueAgeDays === 0 ? ctx.rng.int(0, 1) : ctx.rng.int(0, 7);
    const date = addDays(patient.birthDate, dose.dueAgeDays + delay);
    if (date > today) continue;
    addDose(ctx, patient, dose.id, date, facilityId);
  }
}

/** A new infant at a facility, `ageDays` old today, registered at birth. */
function infant(ctx: SeedContext, home: ID, ageDays: number): Patient {
  const baby = addGeneratedPatient(ctx, { home, ageBand: "child" });
  baby.birthDate = dateFromNow(ctx, -ageDays);
  baby.maritalStatus = "single";
  const born = lagosToIso(baby.birthDate, "11:00");
  baby.createdAt = baby.updatedAt = born;
  baby.mrns = baby.mrns.slice(0, 1).map((m) => ({ ...m, assignedAt: born }));
  for (const c of ctx.db.consents) if (c.patientId === baby.id) c.givenAt = c.createdAt = c.updatedAt = born;
  return baby;
}

export function seedImmunisations(ctx: SeedContext): void {
  const now = new Date(`${dateFromNow(ctx, 0)}T12:00:00Z`);
  const { ILR, LAG, OFA } = FAC;

  // Babies born in the maternity story already have their doses (see maternity.ts)
  const children = ctx.db.patients.filter((p) => !p.motherId && ageInYears(p.birthDate, now) < 15);
  for (const child of children) {
    const years = ageInYears(child.birthDate, now);
    if (child.id === STORY.IBRAHIM) {
      // Missed his second measles dose: shows as "missed" on his card
      giveChildDoses(ctx, child, 456, ["measles-2"]);
      continue;
    }
    if (years < 5) giveChildDoses(ctx, child, 456, ctx.rng.chance(0.25) ? ["measles-2"] : []);
    else if (ctx.rng.chance(0.7)) giveChildDoses(ctx, child, 456);
    // About half the girls aged 9 to 14 have had their HPV dose
    if (child.gender === "female" && years >= 9 && ctx.rng.chance(0.5)) addDose(ctx, child, "hpv-1", addDays(child.birthDate, 9 * 365 + ctx.rng.int(30, 300)), child.mrns[0].facilityId);
  }

  // Five infants at different points on the schedule
  giveChildDoses(ctx, infant(ctx, ILR, 49), 0); // 6-week doses due now
  giveChildDoses(ctx, infant(ctx, LAG, 122), 42); // 10-week doses overdue, 14-week due
  giveChildDoses(ctx, infant(ctx, OFA, 290), 98); // 9-month doses due
  giveChildDoses(ctx, infant(ctx, ILR, 470), 274); // measles 2 due
  const toddler = infant(ctx, OFA, 760);
  giveChildDoses(ctx, toddler, 456, ["penta-3"]); // Penta 3 overdue
  addDose(ctx, toddler, "penta-3", addDays(toddler.birthDate, 101), OFA, "Vaccine out of stock at the clinic that day");
}

/** Td doses for a pregnancy: Td1 at booking, Td2 four weeks later if that date has passed. */
export function giveTdDoses(ctx: SeedContext, patient: Patient, bookedOn: string, facilityId: ID, withTd2 = true): void {
  addDose(ctx, patient, "td-1", bookedOn, facilityId);
  const td2 = addDays(bookedOn, 28);
  if (withTd2 && td2 <= dateFromNow(ctx, 0)) addDose(ctx, patient, "td-2", td2, facilityId);
}
