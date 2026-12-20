/**
 * Shared helpers for building seed data.
 * Every seed file receives a SeedContext and pushes records into ctx.db.
 */
import type { BaseRecord, Database, HospitalProfile, ID, ISODate, ISODateTime } from "@/lib/types";
import { createRng, type Rng } from "@/lib/utils/random";
import { lagosDate, lagosToIso } from "@/lib/utils/time";
import { pad } from "@/lib/utils/ids";

/** Who "created" seed records. Shown as "System" in the UI. */
export const SYSTEM_USER_ID = "system";

/** Fixed seed so every reset gives the same people and stories. */
const RANDOM_SEED = 20261206;

export interface SeedContext {
  /** The moment the seed is built. All dates are relative to this, so the demo always looks current. */
  now: Date;
  /** The hospital this demo is for (names and codes come from here) */
  profile: HospitalProfile;
  rng: Rng;
  db: Database;
  counters: Record<string, number>;
}

export function emptyDatabase(): Database {
  return {
    organisations: [],
    facilities: [],
    departments: [],
    wards: [],
    rooms: [],
    beds: [],
    practitioners: [],
    patients: [],
    consents: [],
    appointments: [],
    schedules: [],
    encounters: [],
    observations: [],
    conditions: [],
    nursingNotes: [],
    wardRounds: [],
    menuItems: [],
    cafeteriaSales: [],
    dietOrders: [],
    mealDeliveries: [],
    documents: [],
    serviceRequests: [],
    diagnosticReports: [],
    medicationRequests: [],
    medicationDispenses: [],
    medicationAdministrations: [],
    theatreBookings: [],
    qualityCases: [],
    ambulances: [],
    ambulanceTrips: [],
    bloodUnits: [],
    injectionDoses: [],
    addedDiagnosisCodes: [],
    deathRecords: [],
    mortuaryCases: [],
    immunizations: [],
    pregnancies: [],
    antenatalVisits: [],
    labourRecords: [],
    priceList: [],
    tariffs: [],
    drugs: [],
    labTests: [],
    supplyItems: [],
    invoices: [],
    payments: [],
    payers: [],
    insurancePlans: [],
    coverages: [],
    preAuthorisations: [],
    claims: [],
    claimResponses: [],
    stockBatches: [],
    stockMovements: [],
    requisitions: [],
    purchaseOrders: [],
    stockTransfers: [],
    leaveRequests: [],
    attendance: [],
    shifts: [],
    onCallSlots: [],
    swapRequests: [],
    workTasks: [],
    auditEvents: [],
    breakGlassGrants: [],
    conversations: [],
    communications: [],
    readReceipts: [],
  };
}

export function createContext(now: Date, profile: HospitalProfile): SeedContext {
  return { now, profile, rng: createRng(RANDOM_SEED), db: emptyDatabase(), counters: {} };
}

/** Readable sequential ids: nextId(ctx, "enc") → "enc-0001", "enc-0002" ... */
export function nextId(ctx: SeedContext, prefix: string): ID {
  const n = (ctx.counters[prefix] ?? 0) + 1;
  ctx.counters[prefix] = n;
  return `${prefix}-${pad(n, 4)}`;
}

/** Next number in a sequence, e.g. for invoice or MRN numbers. */
export function nextNumber(ctx: SeedContext, key: string): number {
  const n = (ctx.counters[key] ?? 0) + 1;
  ctx.counters[key] = n;
  return n;
}

/** The standard BaseRecord fields for a seed record. */
export function stamp<F extends ID | null>(
  facilityId: F,
  at: ISODateTime,
  by: ID = SYSTEM_USER_ID,
): Omit<BaseRecord, "id" | "facilityId"> & { facilityId: F } {
  return { facilityId, recordStatus: "active", createdBy: by, createdAt: at, updatedBy: by, updatedAt: at };
}

/** A Lagos date a number of days from "now" (negative = past). */
export function dateFromNow(ctx: SeedContext, days: number): ISODate {
  return lagosDate(new Date(ctx.now.getTime() + days * 86_400_000));
}

/** A UTC timestamp for a Lagos clock time, some days ago. daysAgo(ctx, 0, "10:30") is today at 10:30 Lagos time. */
export function daysAgo(ctx: SeedContext, days: number, time = "09:00"): ISODateTime {
  if (days === 0) return todayAt(ctx, time);
  return lagosToIso(dateFromNow(ctx, -days), time);
}

/** The seed's story for "today" is written as if it is 10:30 on a clinic morning. */
const STORY_NOW_MINUTES = 10 * 60 + 30;
/** Squeeze today's story so it fits around the real time without spilling into other days. */
const STORY_SQUEEZE = 0.6;

/**
 * Place a "today" story time around the real time the demo is opened, so the
 * queue always looks fresh: 08:00 in the story becomes about 1.5 hours ago,
 * 14:00 becomes about 2 hours from now. Always stays on today's Lagos date.
 */
function todayAt(ctx: SeedContext, time: string): ISODateTime {
  const [h, m] = time.split(":").map(Number);
  const offsetMinutes = (h * 60 + m - STORY_NOW_MINUTES) * STORY_SQUEEZE;
  const target = ctx.now.getTime() + Math.round(offsetMinutes) * 60_000;
  const today = dateFromNow(ctx, 0);
  const dayStart = Date.parse(lagosToIso(today, "00:01"));
  const dayEnd = Date.parse(lagosToIso(today, "23:58"));
  return new Date(Math.min(dayEnd, Math.max(dayStart, target))).toISOString();
}

/** "HH:MM" from hour and minute numbers. */
export function clock(hour: number, minute = 0): string {
  return `${pad(hour, 2)}:${pad(minute, 2)}`;
}

const PHONE_PREFIXES = ["803", "806", "813", "816", "703", "706", "810", "805", "807", "815", "905", "802", "808", "812", "701", "902", "909", "817", "814", "903"];

/** A Nigerian mobile number in E.164 form, e.g. "+2348031234567". */
export function nigerianPhone(rng: Rng): string {
  return `+234${rng.pick(PHONE_PREFIXES)}${pad(rng.int(0, 9_999_999), 7)}`;
}
