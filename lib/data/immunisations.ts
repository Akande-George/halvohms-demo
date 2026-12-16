/**
 * Immunisation: each patient's place on the NPI schedule (given, due,
 * overdue, upcoming), recording a dose, and the clinic's list of who is due.
 *
 * Which doses apply:
 *  - children under 5: the routine childhood schedule;
 *  - girls aged 9 to 14: one HPV dose;
 *  - pregnant women: Td1 at booking, Td2 four weeks later.
 * Doses already given always show, whatever the patient's age now.
 */
import type { FacilityScope, ID, Immunization, ISODate, Patient } from "@/lib/types";
import {
  CHILD_SCHEDULE_MAX_DAYS,
  DUE_WINDOW_DAYS,
  doseLabel,
  findScheduleDose,
  findVaccine,
  HPV_MAX_AGE_YEARS,
  NPI_SCHEDULE,
  vaccineCoding,
  type ScheduleDose,
  type Vaccine,
} from "@/lib/codes/vaccines";
import { richTextLength, richTextToPlain } from "@/lib/utils/rich-text";
import { addDays, ageInYears, lagosDate, lagosToIso, nowIso } from "@/lib/utils/time";
import { assertCan, assertPatientAccess, requireFacility, resolveScope } from "./access";
import { logAudit } from "./audit";
import { NotFoundError, RuleError } from "./errors";
import { getPatient, mrnAt, patientName } from "./patients";
import { activeOnly, findRecord, insertRecord, listRecords } from "./records";

export type DoseStatus = "given" | "due" | "overdue" | "upcoming" | "missed";

export interface ScheduleRow {
  dose: ScheduleDose;
  vaccine: Vaccine;
  label: string;
  status: DoseStatus;
  /** When the dose becomes due. Undefined for Td2 until Td1 is given. */
  dueDate?: ISODate;
  /** The dose given, if it was */
  given?: Immunization;
  /** The latest "not given" entry, e.g. "Child had a fever" */
  notGiven?: Immunization;
}

export interface ImmunisationRecord {
  patientId: ID;
  ageDays: number;
  rows: ScheduleRow[];
  due: number;
  overdue: number;
}

const DAY_MS = 86_400_000;

export function ageInDays(birthDate: ISODate, today: ISODate = lagosDate()): number {
  return Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${birthDate}T00:00:00Z`)) / DAY_MS);
}

/** The pregnancy Td doses count from her current pregnancy's booking date. */
function currentPregnancyBooking(patientId: ID): ISODate | undefined {
  const pregnancy = activeOnly(listRecords("pregnancies")).find((p) => p.patientId === patientId && (p.episodeStatus === "active" || p.episodeStatus === "in-labour"));
  return pregnancy ? lagosDate(pregnancy.bookedAt) : undefined;
}

/**
 * Work out the schedule for one patient. No permission check: callers check.
 * Pure on its inputs, so the clinic list can call it for many patients.
 */
export function buildSchedule(patient: Patient, doses: Immunization[], pregnancyBookedOn?: ISODate, today: ISODate = lagosDate()): ImmunisationRecord {
  const ageDays = ageInDays(patient.birthDate, today);
  const years = ageInYears(patient.birthDate, new Date(`${today}T12:00:00Z`));
  const mine = doses.filter((d) => d.patientId === patient.id && d.recordStatus === "active");
  const givenFor = (id: string) => mine.find((d) => d.scheduleDoseId === id && d.immunizationStatus === "completed");
  const notGivenFor = (id: string) => mine.filter((d) => d.scheduleDoseId === id && d.immunizationStatus === "not-done").sort((a, b) => b.occurrenceAt.localeCompare(a.occurrenceAt))[0];
  // Show a child's full card if any childhood dose is on record, even after age 5
  const hasChildCard = mine.some((d) => findScheduleDose(d.scheduleDoseId)?.group === "child");

  const rows: ScheduleRow[] = [];
  for (const dose of NPI_SCHEDULE) {
    const given = givenFor(dose.id);
    const applies =
      dose.group === "child" ? ageDays < CHILD_SCHEDULE_MAX_DAYS :
      dose.group === "girl" ? patient.gender === "female" && years >= 9 && years <= HPV_MAX_AGE_YEARS :
      !!pregnancyBookedOn;
    if (!given && !applies && !(dose.group === "child" && hasChildCard)) continue;

    let dueDate: ISODate | undefined;
    if (dose.group === "pregnancy") {
      if (dose.doseNumber === 1) dueDate = pregnancyBookedOn;
      else {
        const td1 = givenFor("td-1");
        dueDate = td1 ? addDays(lagosDate(td1.occurrenceAt), dose.dueAgeDays) : undefined;
      }
    } else {
      dueDate = addDays(patient.birthDate, dose.dueAgeDays);
    }

    let status: DoseStatus;
    if (given) status = "given";
    else if (dose.group === "child" && !applies) status = "missed";
    else if (!dueDate || dueDate > today) status = "upcoming";
    else status = addDays(dueDate, DUE_WINDOW_DAYS) < today ? "overdue" : "due";

    rows.push({ dose, vaccine: findVaccine(dose.vaccineId)!, label: doseLabel(dose), status, dueDate, given, notGiven: given ? undefined : notGivenFor(dose.id) });
  }
  return {
    patientId: patient.id,
    ageDays,
    rows,
    due: rows.filter((r) => r.status === "due").length,
    overdue: rows.filter((r) => r.status === "overdue").length,
  };
}

/** One patient's immunisation card. Opening it counts as reading the record. */
export function getImmunisationRecord(patientId: ID): ImmunisationRecord {
  assertCan("immunisations", "view");
  const patient = getPatient(patientId);
  return buildSchedule(patient, listRecords("immunizations"), currentPregnancyBooking(patientId));
}

export interface ImmunisationInput {
  scheduleDoseId: string;
  given: boolean;
  /** Required when not given */
  reason?: string;
  lotNumber?: string;
  expirationDate?: ISODate;
  /** Copied from a child health card: given elsewhere, on this date */
  fromCardDate?: ISODate;
}

/**
 * Record a dose: given today, given elsewhere (from the child health card),
 * or not given with a reason. Checks the dose is due and in order.
 */
export function recordImmunization(patientId: ID, input: ImmunisationInput): Immunization {
  const user = assertCan("immunisations", "create");
  const patient = findRecord("patients", patientId);
  if (!patient) throw new NotFoundError("Patient", patientId);
  assertPatientAccess(patient);
  const facilityId = requireFacility();
  const dose = findScheduleDose(input.scheduleDoseId);
  if (!dose) throw new RuleError("Choose a vaccine dose from the schedule.");
  const vaccine = findVaccine(dose.vaccineId)!;
  const today = lagosDate();
  const record = buildSchedule(patient, listRecords("immunizations"), currentPregnancyBooking(patientId), today);
  const row = record.rows.find((r) => r.dose.id === dose.id);
  if (!row) throw new RuleError(`${doseLabel(dose)} is not on this patient's schedule.`);
  if (row.status === "given") throw new RuleError(`${row.label} was already given on ${lagosDate(row.given!.occurrenceAt)}.`);

  const fromCard = !!input.fromCardDate;
  if (input.given) {
    const on = input.fromCardDate ?? today;
    if (on > today) throw new RuleError("The date given cannot be in the future.");
    if (on < patient.birthDate) throw new RuleError("The date given is before the patient was born.");
    if (dose.group === "pregnancy" && dose.doseNumber === 2 && !row.dueDate) throw new RuleError("Give Td1 first. Td2 is due four weeks later.");
    // A dose may not be given before it is due (catching up later is fine)
    if (!fromCard && row.dueDate && row.dueDate > today) throw new RuleError(`Too early: ${row.label} is due from ${row.dueDate} (${row.dose.visit}).`);
    // Earlier doses of the same vaccine must be on record first
    const earlier = record.rows.find((r) => r.dose.vaccineId === dose.vaccineId && r.dose.group === dose.group && r.dose.doseNumber < dose.doseNumber && r.dose.doseNumber > 0 && r.status !== "given");
    if (earlier) throw new RuleError(`Record ${earlier.label} first.`);
    if (!fromCard) {
      if (!input.lotNumber?.trim()) throw new RuleError("Enter the batch (lot) number from the vial.");
      if (!input.expirationDate) throw new RuleError("Enter the vial's expiry date.");
      if (input.expirationDate < today) throw new RuleError("This vial has expired. Do not use it.");
    }
  } else if (richTextLength(input.reason) < 5) {
    throw new RuleError("Say why the dose was not given.");
  }

  const givenHere = input.given && !fromCard;
  const saved = insertRecord(
    "immunizations",
    {
      resourceType: "Immunization",
      facilityId,
      patientId,
      vaccineCode: vaccineCoding(vaccine),
      scheduleDoseId: dose.id,
      immunizationStatus: input.given ? "completed" : "not-done",
      statusReason: input.given ? undefined : input.reason!.trim(),
      occurrenceAt: input.fromCardDate ? lagosToIso(input.fromCardDate, "10:00") : nowIso(),
      lotNumber: givenHere ? input.lotNumber!.trim().toUpperCase() : undefined,
      expirationDate: givenHere ? input.expirationDate : undefined,
      site: givenHere ? vaccine.site : undefined,
      route: givenHere ? vaccine.route : undefined,
      doseQuantity: givenHere ? vaccine.dose : undefined,
      performerId: user.id,
      reportedFromCard: fromCard || undefined,
    },
    user.id,
    "imm",
  );
  const what = !input.given ? `${row.label} not given: ${richTextToPlain(input.reason)}` : fromCard ? `${row.label} copied from the child health card` : `Gave ${row.label}`;
  logAudit({ action: "create", resourceType: "Immunization", resourceId: saved.id, patientId, facilityId, summary: what });
  return saved;
}

// ─── Clinic list ────────────────────────────────────────────────────────

export interface ClinicRow {
  patientId: ID;
  name: string;
  mrn?: string;
  ageLabel: string;
  group: "child" | "girl" | "pregnancy";
  due: string[];
  overdue: string[];
  /** Next dose that is not yet due, for "coming up" */
  nextUpcoming?: { label: string; dueDate: ISODate };
}

/** "6 days", "6 weeks", "11 months", "3 years" */
export function formatAge(birthDate: ISODate, today: ISODate = lagosDate()): string {
  const days = ageInDays(birthDate, today);
  if (days < 14) return `${days} ${days === 1 ? "day" : "days"}`;
  if (days < 98) return `${Math.floor(days / 7)} weeks`;
  if (days < 730) return `${Math.floor(days / 30.44)} months`;
  return `${ageInYears(birthDate, new Date(`${today}T12:00:00Z`))} years`;
}

/** Everyone in scope with a dose due, overdue or coming up in the next 30 days. Overdue first. */
export function getImmunisationClinic(scope?: FacilityScope): ClinicRow[] {
  assertCan("immunisations", "view");
  const facilityIds = resolveScope(scope);
  const doses = listRecords("immunizations");
  const pregnancies = activeOnly(listRecords("pregnancies")).filter((p) => p.episodeStatus === "active" || p.episodeStatus === "in-labour");
  const today = lagosDate();
  const soon = addDays(today, 30);
  const rows: ClinicRow[] = [];
  for (const patient of activeOnly(listRecords("patients"))) {
    const home = patient.mrns.find((m) => facilityIds.includes(m.facilityId));
    if (!home || patient.mergedIntoId) continue;
    const pregnancy = pregnancies.find((p) => p.patientId === patient.id);
    const card = buildSchedule(patient, doses, pregnancy ? lagosDate(pregnancy.bookedAt) : undefined, today);
    const pending = card.rows.filter((r) => r.status === "due" || r.status === "overdue");
    // "Coming up" only counts doses due in the next 30 days
    const upcoming = card.rows.filter((r) => r.status === "upcoming" && r.dueDate && r.dueDate <= soon).sort((a, b) => a.dueDate!.localeCompare(b.dueDate!))[0];
    if (pending.length === 0 && !upcoming) continue;
    rows.push({
      patientId: patient.id,
      name: patientName(patient),
      mrn: mrnAt(patient, home.facilityId),
      ageLabel: formatAge(patient.birthDate, today),
      group: pending[0]?.dose.group ?? upcoming!.dose.group,
      due: pending.filter((r) => r.status === "due").map((r) => r.label),
      overdue: pending.filter((r) => r.status === "overdue").map((r) => r.label),
      nextUpcoming: upcoming ? { label: upcoming.label, dueDate: upcoming.dueDate! } : undefined,
    });
  }
  return rows.sort((a, b) => b.overdue.length - a.overdue.length || b.due.length - a.due.length || a.name.localeCompare(b.name));
}
