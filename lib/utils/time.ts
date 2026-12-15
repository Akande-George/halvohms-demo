/**
 * Time helpers. We STORE UTC ISO strings and DISPLAY Lagos time.
 * Africa/Lagos is UTC+1 all year (no daylight saving).
 */
import type { ISODate, ISODateTime } from "@/lib/types";

export const DISPLAY_TIME_ZONE = "Africa/Lagos";

/** Current time as a UTC ISO string. */
export function nowIso(): ISODateTime {
  return new Date().toISOString();
}

/** Add minutes to a date and return a UTC ISO string. */
export function addMinutesIso(from: Date | string, minutes: number): ISODateTime {
  return new Date(new Date(from).getTime() + minutes * 60_000).toISOString();
}

export function addDaysIso(from: Date | string, days: number): ISODateTime {
  return addMinutesIso(from, days * 24 * 60);
}

/** Calendar date (YYYY-MM-DD) as seen in Lagos. */
export function lagosDate(value: Date | string = new Date()): ISODate {
  // en-CA formats dates as YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", { timeZone: DISPLAY_TIME_ZONE }).format(new Date(value));
}

/** Build a UTC ISO string from a Lagos calendar date and a Lagos clock time ("14:30"). */
export function lagosToIso(date: ISODate, time = "00:00"): ISODateTime {
  // Lagos is a fixed UTC+01:00 offset
  return new Date(`${date}T${time}:00+01:00`).toISOString();
}

/** A plain date moved by whole days: addDays("2026-12-31", 1) is "2027-01-01". */
export function addDays(date: ISODate, days: number): ISODate {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** The Monday of the week that contains this date. */
export function mondayOf(date: ISODate): ISODate {
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  return addDays(date, weekday === 0 ? -6 : 1 - weekday);
}

/** "Mon 7 Dec" for a plain date. */
export function formatDayShort(date: ISODate): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(new Date(`${date}T00:00:00Z`));
}

/** "6 Dec 2026, 10:30" in Lagos time. */
export function formatDateTime(value: string | undefined): string {
  if (!value) return "";
  return new Intl.DateTimeFormat("en-NG", {
    timeZone: DISPLAY_TIME_ZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(value));
}

/** "6 Dec 2026" in Lagos time. */
export function formatDate(value: string | undefined): string {
  if (!value) return "";
  // Plain dates (YYYY-MM-DD) have no time, so read them at Lagos noon to avoid day shifts
  const date = value.length === 10 ? new Date(`${value}T12:00:00+01:00`) : new Date(value);
  return new Intl.DateTimeFormat("en-NG", {
    timeZone: DISPLAY_TIME_ZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

/** Age in whole years from a birth date. */
export function ageInYears(birthDate: ISODate, at: Date = new Date()): number {
  const birth = new Date(`${birthDate}T00:00:00Z`);
  let age = at.getUTCFullYear() - birth.getUTCFullYear();
  const beforeBirthday =
    at.getUTCMonth() < birth.getUTCMonth() ||
    (at.getUTCMonth() === birth.getUTCMonth() && at.getUTCDate() < birth.getUTCDate());
  if (beforeBirthday) age -= 1;
  return age;
}

/** Whole days from now until a date (negative if it has passed). */
export function daysUntil(date: ISODate | ISODateTime, from: Date = new Date()): number {
  // A plain date: count calendar days from today in Lagos (26 Dec from 6 Dec = 20)
  if (date.length === 10) return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${lagosDate(from)}T00:00:00Z`)) / 86_400_000);
  return Math.floor((new Date(date).getTime() - from.getTime()) / 86_400_000);
}

/** Hour of the day (0–23) in Lagos. */
export function lagosHour(value: Date = new Date()): number {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: DISPLAY_TIME_ZONE, hour: "2-digit", hour12: false }).format(value)) % 24;
}

/** The nursing shift at a moment, Lagos time: morning 8–14, afternoon 14–20, night 20–8. */
export function shiftAt(value: Date = new Date()): "morning" | "afternoon" | "night" {
  const h = lagosHour(value);
  return h >= 8 && h < 14 ? "morning" : h >= 14 && h < 20 ? "afternoon" : "night";
}

/** "Sunday 6 December 2026" in Lagos time. */
export function formatLongDate(value: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: DISPLAY_TIME_ZONE, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(value);
}

/** "Sunday" in Lagos time. */
export function formatWeekday(value: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: DISPLAY_TIME_ZONE, weekday: "long" }).format(value);
}

/** "6 December 2026" in Lagos time. */
export function formatDayMonthYear(value: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: DISPLAY_TIME_ZONE, day: "numeric", month: "long", year: "numeric" }).format(value);
}

/** "09:40" in Lagos time (24-hour clock). */
export function formatTime(value: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: DISPLAY_TIME_ZONE, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(value));
}

/** The divider label between days in a chat: "Today", "Yesterday", or "Mon 14 Dec 2026" (Lagos dates). */
export function dayLabel(value: string, now: Date = new Date()): string {
  const day = lagosDate(value);
  const today = lagosDate(now);
  if (day === today) return "Today";
  if (day === addDays(today, -1)) return "Yesterday";
  return new Intl.DateTimeFormat("en-GB", { timeZone: DISPLAY_TIME_ZONE, weekday: "short", day: "numeric", month: "short", year: "numeric" })
    .format(new Date(value))
    .replace(",", "");
}
