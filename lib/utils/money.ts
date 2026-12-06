/**
 * Money helpers. We STORE integer kobo (₦1 = 100 kobo) so sums never
 * suffer from floating point errors, and DISPLAY naira.
 */
import type { Kobo } from "@/lib/types";

/** ₦2,500 → 250000 */
export function nairaToKobo(naira: number): Kobo {
  return Math.round(naira * 100);
}

/** 250000 → 2500 */
export function koboToNaira(kobo: Kobo): number {
  return kobo / 100;
}

const nairaFormat = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  minimumFractionDigits: 2,
});

/** 250000 → "₦2,500.00" */
export function formatNaira(kobo: Kobo): string {
  return nairaFormat.format(kobo / 100);
}

/** Add up a list of kobo amounts. */
export function sumKobo(amounts: Kobo[]): Kobo {
  return amounts.reduce((total, amount) => total + amount, 0);
}

/** Percentage of an amount, rounded to the nearest kobo. */
export function percentOf(kobo: Kobo, percent: number): Kobo {
  return Math.round((kobo * percent) / 100);
}

const wholeNairaFormat = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 });

/** 250000 → "₦2,500" (for dashboard tiles, where kobo is noise) */
export function formatNairaWhole(kobo: Kobo): string {
  return wholeNairaFormat.format(Math.round(kobo / 100));
}
