/** Helpers that make ids and human-readable reference numbers. */

/** A unique id with a readable prefix, e.g. "pat-k3j9x2q8ab01". */
export function newId(prefix: string): string {
  const random =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().replace(/-/g, "").slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  return `${prefix}-${random}`;
}

/** Pad a number with zeros: pad(42, 6) → "000042" */
export function pad(value: number, length: number): string {
  return String(value).padStart(length, "0");
}
