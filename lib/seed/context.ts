/**
 * Shared helpers for building seed data.
 * Every seed file receives a SeedContext and pushes records into ctx.db.
 */
import type { BaseRecord, Database, ID, ISODate, ISODateTime } from "@/lib/types";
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
    documents: [],
    serviceRequests: [],
    diagnosticReports: [],
    medicationRequests: [],
    medicationDispenses: [],
    medicationAdministrations: [],
    theatreBookings: [],
    priceList: [],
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
  };
}

export function createContext(now: Date): SeedContext {
  return { now, rng: createRng(RANDOM_SEED), db: emptyDatabase(), counters: {} };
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
  return lagosToIso(dateFromNow(ctx, -days), time);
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
