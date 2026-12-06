/**
 * Read how often a medicine is taken from the prescription's frequency text.
 * Understands the usual Nigerian prescribing shorthand: OD, BD, TDS, QDS,
 * "8 hourly", "daily", "nocte".
 */
export function dosesPerDay(frequency: string): number {
  const f = frequency.toUpperCase();
  if (/\bQDS\b|\bQID\b|6 ?HOURLY/.test(f)) return 4;
  if (/\bTDS\b|\bTID\b|8 ?HOURLY/.test(f)) return 3;
  if (/\bBD\b|\bBID\b|12 ?HOURLY/.test(f)) return 2;
  if (/\bOD\b|DAILY|NOCTE|\bMANE\b|24 ?HOURLY/.test(f)) return 1;
  return 0; // e.g. "as needed", "after each loose stool"
}
