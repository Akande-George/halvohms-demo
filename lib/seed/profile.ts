/**
 * The hospital the demo is built for. Visitors type their own hospital name
 * on the start page; until they do, the demo uses MEDhub Hospital.
 */
import type { HospitalProfile } from "@/lib/types";

export const DEFAULT_HOSPITAL: HospitalProfile = { name: "MEDhub Hospital", code: "MDH" };

/** Words that make poor initials: "St. Mary's Hospital" → "SM", not "SMH". */
const SKIP_WORDS = new Set(["the", "of", "and", "&", "hospital", "hospitals", "clinic", "clinics", "health", "medical", "centre", "center", "group", "ltd", "limited"]);

/**
 * Suggest a short code from a hospital name:
 * "Lagoon Hospitals" → "LAG", "St. Nicholas Hospital" → "SN", "Reddington Multi-Specialist" → "RMS".
 */
export function suggestHospitalCode(name: string): string {
  const words = name
    .replace(/[^A-Za-z\s-]/g, " ")
    .split(/[\s-]+/)
    .filter(Boolean);
  const meaningful = words.filter((w) => !SKIP_WORDS.has(w.toLowerCase()));
  const pool = meaningful.length > 0 ? meaningful : words;
  if (pool.length === 0) return DEFAULT_HOSPITAL.code;
  // One word: its first three letters. Several words: their initials (up to four).
  const code = pool.length === 1 ? pool[0].slice(0, 3) : pool.slice(0, 4).map((w) => w[0]).join("");
  return code.toUpperCase().padEnd(2, "X");
}

/** Names of the three demo facilities, built from the hospital name. */
export function facilityNames(profile: HospitalProfile) {
  return {
    main: `${profile.name}, Ilorin`,
    branch: `${profile.name}, Lekki`,
    clinic: `${profile.name} Primary Care, Offa`,
  };
}

/** "Lagoon Hospitals" → "lagoonhospitals.example", for made-up staff emails. */
export function emailDomain(profile: HospitalProfile): string {
  const slug = profile.name.toLowerCase().replace(/[^a-z0-9]+/g, "");
  return `${slug || "medhub"}.example`;
}
