/**
 * Pregnancy arithmetic: gestational age, expected delivery date, the WHO
 * antenatal contact schedule, and partograph checks during labour.
 * Pure functions: no data store, so the seed and the pages can both use them.
 */
import type { ISODate, ISODateTime, LabourRecord, PartographEntry } from "@/lib/types";
import { addDays, lagosDate } from "./time";

const DAY_MS = 86_400_000;

/** Naegele's rule: the expected date of delivery is 280 days after the LMP. */
export function eddFromLmp(lmp: ISODate): ISODate {
  return addDays(lmp, 280);
}

/** Whole days from the LMP to a moment (or today). */
export function gestationDays(lmp: ISODate, at: Date | string = new Date()): number {
  const from = Date.parse(`${lmp}T00:00:00Z`);
  const to = Date.parse(`${lagosDate(at)}T00:00:00Z`);
  return Math.max(0, Math.round((to - from) / DAY_MS));
}

export function gestationWeeks(lmp: ISODate, at: Date | string = new Date()): number {
  return Math.floor(gestationDays(lmp, at) / 7);
}

/** "38 weeks 2 days", or "38+2" when short */
export function formatGestation(lmp: ISODate, at: Date | string = new Date(), short = false): string {
  const days = gestationDays(lmp, at);
  const w = Math.floor(days / 7);
  const d = days % 7;
  if (short) return `${w}+${d}`;
  return `${w} ${w === 1 ? "week" : "weeks"}${d ? ` ${d} ${d === 1 ? "day" : "days"}` : ""}`;
}

/** The LMP that gives a gestation of `weeks` today, e.g. for a booking where only the scan age is known. */
export function lmpForGestation(weeks: number, days = 0, today: Date = new Date()): ISODate {
  return addDays(lagosDate(today), -(weeks * 7 + days));
}

/** WHO 2016: eight antenatal contacts, at these weeks of pregnancy. */
export const ANC_CONTACT_WEEKS = [12, 20, 26, 30, 34, 36, 38, 40];

/** The date of the next recommended contact after this gestation. Past 40 weeks: a week later. */
export function nextContactDate(lmp: ISODate, at: Date | string = new Date()): ISODate {
  const weeks = gestationDays(lmp, at) / 7;
  const next = ANC_CONTACT_WEEKS.find((w) => w > weeks + 0.5);
  return next ? addDays(lmp, next * 7) : addDays(lagosDate(at), 7);
}

// ─── Labour (partograph) ────────────────────────────────────────────────

/** Active labour starts at 4 cm (WHO modified partograph). */
export const ACTIVE_PHASE_CM = 4;
/** The action line is 4 hours to the right of the alert line. */
export const ACTION_LINE_HOURS = 4;

const hoursBetween = (from: ISODateTime, to: ISODateTime) => (Date.parse(to) - Date.parse(from)) / 3_600_000;

/**
 * Where the alert line expects the cervix to be at this moment:
 * 4 cm when active labour starts, then 1 cm an hour, up to 10 cm.
 */
export function alertLineCm(activePhaseAt: ISODateTime, at: ISODateTime): number {
  return Math.min(10, ACTIVE_PHASE_CM + Math.max(0, hoursBetween(activePhaseAt, at)));
}

export type LabourWarningLevel = "warn" | "danger";
export interface LabourWarning {
  level: LabourWarningLevel;
  message: string;
}

/** Warnings for the latest partograph check. An empty list means labour is going normally. */
export function labourWarnings(record: Pick<LabourRecord, "activePhaseAt" | "entries">): LabourWarning[] {
  const latest: PartographEntry | undefined = record.entries.at(-1);
  if (!latest) return [];
  const warnings: LabourWarning[] = [];
  if (record.activePhaseAt && latest.dilatationCm < 10) {
    const behind = alertLineCm(record.activePhaseAt, latest.at) - latest.dilatationCm;
    // The action line is 4 hours (so 4 cm) to the right of the alert line
    if (behind >= ACTION_LINE_HOURS) warnings.push({ level: "danger", message: "Crossed the action line: labour is not progressing. A doctor must decide now (augment or caesarean section)." });
    else if (behind > 0.25) warnings.push({ level: "warn", message: `Right of the alert line: the cervix is ${latest.dilatationCm} cm, about ${Math.max(1, Math.round(behind))} cm behind. Tell the doctor and check more often.` });
  }
  if (latest.fetalHeartRate < 110 || latest.fetalHeartRate > 160) warnings.push({ level: "danger", message: `Fetal heart rate ${latest.fetalHeartRate} a minute is outside 110 to 160. Possible fetal distress.` });
  if (latest.liquor === "meconium") warnings.push({ level: "warn", message: "Meconium-stained liquor. Watch the fetal heart closely." });
  if (latest.liquor === "blood-stained") warnings.push({ level: "danger", message: "Blood-stained liquor. Rule out abruption." });
  if ((latest.systolic ?? 0) >= 160 || (latest.diastolic ?? 0) >= 110) warnings.push({ level: "danger", message: `Blood pressure ${latest.systolic}/${latest.diastolic} is severely high. Treat it and watch for eclampsia.` });
  return warnings;
}

/** Postpartum haemorrhage: 500 mL or more after a vaginal birth, 1000 mL or more at caesarean section. */
export function isPostpartumHaemorrhage(bloodLossMl: number, caesarean: boolean): boolean {
  return bloodLossMl >= (caesarean ? 1000 : 500);
}
