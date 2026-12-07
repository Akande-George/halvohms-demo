/**
 * NEWS2, the National Early Warning Score (Royal College of Physicians, 2017).
 * Each vital sign scores 0 to 3; the total says how worried to be.
 * We do not record oxygen therapy or new confusion yet, so the score assumes
 * room air and an alert patient, and says so on screen.
 */

export interface News2Input {
  respiratoryRate?: number;
  spo2?: number;
  systolic?: number;
  heartRate?: number;
  temperature?: number;
}

export interface News2Part {
  label: string;
  value?: number;
  unit: string;
  points: number;
}

export interface News2Result {
  score: number;
  /** low: 0-4; low-medium: a single 3; medium: 5-6; high: 7 or more */
  risk: "low" | "low-medium" | "medium" | "high";
  parts: News2Part[];
  /** How many of the five measured signs were available */
  measured: number;
  advice: string;
}

/** Find the points for a value from a list of [upper limit, points] bands. */
function band(value: number | undefined, bands: [number, number][], top: number): number {
  if (value === undefined) return 0;
  for (const [limit, points] of bands) if (value <= limit) return points;
  return top;
}

export function news2(v: News2Input): News2Result {
  const parts: News2Part[] = [
    { label: "Breathing rate", value: v.respiratoryRate, unit: "/min", points: band(v.respiratoryRate, [[8, 3], [11, 1], [20, 0], [24, 2]], 3) },
    { label: "Oxygen (SpO₂)", value: v.spo2, unit: "%", points: band(v.spo2, [[91, 3], [93, 2], [95, 1]], 0) },
    { label: "BP systolic", value: v.systolic, unit: "mmHg", points: band(v.systolic, [[90, 3], [100, 2], [110, 1], [219, 0]], 3) },
    { label: "Pulse", value: v.heartRate, unit: "/min", points: band(v.heartRate, [[40, 3], [50, 1], [90, 0], [110, 1], [130, 2]], 3) },
    { label: "Temperature", value: v.temperature, unit: "°C", points: band(v.temperature, [[35, 3], [36, 1], [38, 0], [39, 1]], 2) },
  ];
  const score = parts.reduce((t, p) => t + p.points, 0);
  const anyThree = parts.some((p) => p.points === 3);
  const risk = score >= 7 ? "high" : score >= 5 ? "medium" : anyThree ? "low-medium" : "low";
  const advice = {
    high: "Emergency response: tell the doctor now and consider moving to a higher level of care. Monitor continuously.",
    medium: "Urgent review by a doctor within the hour. Observations at least every hour.",
    "low-medium": "One sign is far from normal: ask a doctor to review today. Observations at least every hour.",
    low: score === 0 ? "Keep observations every 12 hours." : "Nurse to assess. Observations at least every 4 to 6 hours.",
  }[risk];
  return { score, risk, parts, measured: parts.filter((p) => p.value !== undefined).length, advice };
}
