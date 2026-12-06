/**
 * A seeded random number generator for the seed data.
 * The same seed always gives the same numbers, so every "Reset demo data"
 * produces the same patients and stories, which makes demos repeatable.
 */
export interface Rng {
  /** Number from 0 (inclusive) to 1 (exclusive) */
  next(): number;
  /** Whole number from min to max (both inclusive) */
  int(min: number, max: number): number;
  /** Pick one item from a list */
  pick<T>(items: readonly T[]): T;
  /** True with the given probability (0 to 1) */
  chance(probability: number): boolean;
}

export function createRng(seed: number): Rng {
  // mulberry32: tiny, fast and good enough for fake data
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    pick: (items) => items[Math.floor(next() * items.length)],
    chance: (probability) => next() < probability,
  };
}
