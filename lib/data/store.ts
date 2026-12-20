/**
 * The storage engine. This is the ONLY file that touches localStorage.
 *
 * Each collection (patients, encounters, ...) is saved under its own key,
 * e.g. "hms-demo:v1:patients", as a JSON array. A copy is kept in memory so
 * reads are fast. When we move to PostgreSQL, this file is what gets replaced.
 *
 * Next.js also renders client components once on the server, where there is
 * no localStorage. There we fall back to an in-memory copy of the seed data,
 * so nothing crashes. Pages should show real data only after they mount.
 */
import type { CollectionName, Database, HospitalProfile } from "@/lib/types";
import { buildSeed, DEFAULT_HOSPITAL } from "@/lib/seed";

const PREFIX = "hms-demo:v1:";
const META_KEY = `${PREFIX}meta`;
/** Bump this when the shape of stored data changes; old data is then re-seeded. */
const SCHEMA_VERSION = 17;

interface StoreMeta {
  schemaVersion: number;
  seededAt: string;
}

let memory: Partial<Database> = {};
let serverSeed: Database | null = null;
let checkedMeta = false;

// ─── Change notifications (lets React re-render when data changes) ──────

const listeners = new Set<() => void>();
let version = 0;

/** Subscribe to data changes. Returns an unsubscribe function. Works with React's useSyncExternalStore. */
export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** A number that goes up on every change. Use it as the snapshot in useSyncExternalStore. */
export function getVersion(): number {
  return version;
}

function notify(): void {
  version += 1;
  listeners.forEach((listener) => listener());
}

// ─── Low-level helpers ──────────────────────────────────────────────────

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function readKey<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    // Corrupt JSON: treat as missing
    return null;
  }
}

/** True when the browser refused to save (its storage is full). The demo then runs from memory only. */
let storageFull = false;

/** Save one value. Returns false (and remembers it) if the browser refused. */
function writeKey(key: string, value: unknown): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    // Most likely the browser's storage quota is full
    console.warn("Could not save demo data", error);
    storageFull = true;
    return false;
  }
}

/** True if this browser could not save the demo data, so changes are lost on reload. */
export function isStorageFull(): boolean {
  return storageFull;
}

// ─── Compact storage ────────────────────────────────────────────────────
// The browser keeps only about 5 MB, and most records were never edited, so
// "updated by/at" repeat "created by/at" and the status is "active". Those
// copies are left out when saving and put back when loading. Every record in
// memory still has all its fields.

/** Collections without the standard record fields are stored as they are. */
const PLAIN_COLLECTIONS = new Set<string>(["auditEvents", "breakGlassGrants"]);

type Row = Record<string, unknown>;

function packRows(name: string, rows: unknown): unknown {
  if (PLAIN_COLLECTIONS.has(name) || !Array.isArray(rows)) return rows;
  return rows.map((row: Row) => {
    const packed = { ...row };
    if (packed.updatedAt === packed.createdAt) delete packed.updatedAt;
    if (packed.updatedBy === packed.createdBy) delete packed.updatedBy;
    if (packed.recordStatus === "active") delete packed.recordStatus;
    return packed;
  });
}

function unpackRows<T>(name: string, rows: T): T {
  if (PLAIN_COLLECTIONS.has(name) || !Array.isArray(rows)) return rows;
  for (const row of rows as Row[]) {
    if (!("createdAt" in row)) continue;
    row.updatedAt ??= row.createdAt;
    row.updatedBy ??= row.createdBy;
    row.recordStatus ??= "active";
  }
  return rows;
}

/** Where the visitor's hospital name is kept. It survives "Reset demo data". */
const HOSPITAL_KEY = `${PREFIX}setting:hospital`;

/** The hospital the demo is set up for, or null if the visitor has not chosen yet. */
export function readHospitalProfile(): HospitalProfile | null {
  if (!isBrowser()) return null;
  const saved = readKey<HospitalProfile>(HOSPITAL_KEY);
  // The product was renamed from MEDhub: a browser that chose the old default gets the new one
  if (saved?.code === "MDH" && saved.name === "MEDhub Hospital") return DEFAULT_HOSPITAL;
  return saved;
}

/** Build a fresh seed for the saved hospital (Halvo Hospital if none is saved). */
function freshSeed(): Database {
  return buildSeed(new Date(), readHospitalProfile() ?? DEFAULT_HOSPITAL);
}

/** Write a full seed into storage and memory. */
function writeSeed(seed: Database): void {
  memory = {};
  storageFull = false;
  // Clear the old copy first (but keep settings such as the hospital name), so there is room for the new one
  window.localStorage.removeItem(META_KEY);
  const oldKeys: string[] = [];
  for (let i = 0; i < window.localStorage.length; i++) {
    const key = window.localStorage.key(i);
    if (key?.startsWith(PREFIX) && !key.startsWith(`${PREFIX}setting:`)) oldKeys.push(key);
  }
  oldKeys.forEach((key) => window.localStorage.removeItem(key));

  let allSaved = true;
  for (const name of Object.keys(seed) as CollectionName[]) {
    if (!writeKey(PREFIX + name, packRows(name, seed[name]))) allSaved = false;
    (memory as Record<string, unknown>)[name] = seed[name];
  }
  // Only mark the data as saved when every part was saved. Otherwise the next
  // page load would trust a half-saved copy and show empty lists.
  if (allSaved) {
    const meta: StoreMeta = { schemaVersion: SCHEMA_VERSION, seededAt: new Date().toISOString() };
    writeKey(META_KEY, meta);
  }
}

/** First time in a browser: seed the data if there is none, if it is from an older version, or if it was only half saved. */
function ensureSeeded(): void {
  if (checkedMeta) return;
  checkedMeta = true;
  const meta = readKey<StoreMeta>(META_KEY);
  const halfSaved = window.localStorage.getItem(`${PREFIX}facilities`) === null || window.localStorage.getItem(`${PREFIX}practitioners`) === null;
  if (!meta || meta.schemaVersion !== SCHEMA_VERSION || halfSaved) {
    writeSeed(freshSeed());
    // This runs while a page is drawing, so tell listeners (the storage-full warning) just after
    if (storageFull) queueMicrotask(notify);
  }
}

// ─── Public API for the rest of lib/data ────────────────────────────────

/**
 * Read a whole collection. Treat the result as read-only: always save
 * changes through writeCollection() so they are stored and listeners hear about it.
 */
export function readCollection<K extends CollectionName>(name: K): Database[K] {
  if (!isBrowser()) {
    serverSeed ??= buildSeed();
    return serverSeed[name];
  }
  ensureSeeded();
  const cached = memory[name];
  if (cached) return cached;
  const stored = unpackRows(name, readKey<Database[K]>(PREFIX + name) ?? ([] as unknown as Database[K]));
  memory[name] = stored;
  return stored;
}

/**
 * Replace a whole collection.
 * `silent` skips the change notification; the audit log uses this so that
 * logging a read during a render does not cause another render.
 */
export function writeCollection<K extends CollectionName>(name: K, rows: Database[K], silent = false): void {
  if (!isBrowser()) {
    // On the server we never persist anything
    serverSeed ??= buildSeed();
    serverSeed[name] = rows;
    return;
  }
  ensureSeeded();
  memory[name] = rows;
  writeKey(PREFIX + name, packRows(name, rows));
  if (!silent) notify();
}

/** Small key-value store for things that are not collections (the current session). */
export function readSetting<T>(key: string): T | null {
  if (!isBrowser()) return null;
  return readKey<T>(`${PREFIX}setting:${key}`);
}

export function writeSetting(key: string, value: unknown): void {
  if (!isBrowser()) return;
  if (value === null) window.localStorage.removeItem(`${PREFIX}setting:${key}`);
  else writeKey(`${PREFIX}setting:${key}`, value);
  notify();
}

/** Throw away all stored data and load a fresh copy of the seed. */
export function reseed(): void {
  if (!isBrowser()) {
    serverSeed = buildSeed();
    return;
  }
  writeSeed(freshSeed());
  checkedMeta = true;
  notify();
}

/** Save the visitor's hospital and rebuild all demo data around its name. */
export function reseedForHospital(profile: HospitalProfile): void {
  if (!isBrowser()) return;
  writeKey(HOSPITAL_KEY, profile);
  reseed();
}

/** When the seed was last loaded. */
export function getSeededAt(): string | null {
  if (!isBrowser()) return null;
  return readKey<StoreMeta>(META_KEY)?.seededAt ?? null;
}

// Keep several open tabs in step: if another tab changes the data, drop our cache.
if (isBrowser()) {
  window.addEventListener("storage", (event) => {
    if (!event.key?.startsWith(PREFIX)) return;
    memory = {};
    checkedMeta = false;
    notify();
  });
}

/** Roughly how many bytes the demo keeps in this browser (localStorage stores 2 bytes a character). */
export function storageBytesUsed(): number {
  if (!isBrowser()) return 0;
  let chars = 0;
  for (let i = 0; i < window.localStorage.length; i++) {
    const key = window.localStorage.key(i);
    if (key?.startsWith(PREFIX)) chars += key.length + (window.localStorage.getItem(key)?.length ?? 0);
  }
  return chars * 2;
}
