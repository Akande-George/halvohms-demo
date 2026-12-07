/**
 * Antenatal risk scoring. Adds up points for risk factors from her history,
 * her booking details and her latest antenatal visit, and gives a level:
 *   0–1 low, 2–3 moderate, 4 or more high.
 * Every point comes with a plain reason, so the midwife can see why.
 *
 * Based on common Nigerian and WHO antenatal risk criteria. It supports
 * clinical judgement; it does not replace it.
 */
import type { AntenatalVisit, ISODate, Pregnancy } from "@/lib/types";
import { ageInYears } from "@/lib/utils/time";
import { gestationWeeks } from "@/lib/utils/pregnancy";

export type RiskLevel = "low" | "moderate" | "high";

export interface RiskFactor {
  label: string;
  points: number;
}

export interface RiskScore {
  score: number;
  level: RiskLevel;
  factors: RiskFactor[];
  advice: string;
}

export const RISK_ADVICE: Record<RiskLevel, string> = {
  low: "Routine antenatal care. She can deliver at a primary care clinic with a skilled midwife.",
  moderate: "A doctor should see her at every visit. Plan delivery in a hospital.",
  high: "Consultant obstetric care. Deliver in a hospital with a theatre and blood. Refer from a primary care clinic.",
};

export const RISK_LABEL: Record<RiskLevel, string> = { low: "Low risk", moderate: "Moderate risk", high: "High risk" };

const PROTEIN_ORDER = ["nil", "trace", "1+", "2+", "3+"] as const;

export function scorePregnancy(
  pregnancy: Pick<Pregnancy, "lmp" | "parity" | "history" | "bookedAt" | "episodeStatus">,
  visits: Pick<AntenatalVisit, "visitAt" | "systolic" | "diastolic" | "proteinuria" | "haemoglobin" | "presentation" | "vaginalBleeding" | "reducedFetalMovements" | "gestationWeeks">[],
  motherBirthDate: ISODate,
  today: Date = new Date(),
): RiskScore {
  const factors: RiskFactor[] = [];
  const add = (when: boolean, label: string, points: number) => {
    if (when) factors.push({ label, points });
  };
  const h = pregnancy.history;
  const age = ageInYears(motherBirthDate, new Date(pregnancy.bookedAt));
  const sorted = [...visits].sort((a, b) => a.visitAt.localeCompare(b.visitAt));
  const latest = sorted.at(-1);
  const latestHb = sorted.findLast((v) => v.haemoglobin !== undefined)?.haemoglobin;
  const weeks = gestationWeeks(pregnancy.lmp, today);

  // From her age and history
  add(age < 18, `Young mother (${age} years at booking)`, 2);
  add(age >= 35, `Older mother (${age} years at booking)`, 2);
  add(pregnancy.parity >= 5, `Five or more previous births (para ${pregnancy.parity})`, 2);
  add(h.previousCaesarean, "Previous caesarean section", 2);
  add(h.previousStillbirthOrLoss, "Previous stillbirth or newborn death", 2);
  add(h.previousPostpartumHaemorrhage, "Bled heavily after a previous birth", 2);
  add(h.heightCm !== undefined && h.heightCm < 150, `Short stature (${h.heightCm} cm): risk of obstructed labour`, 1);
  add(h.multiplePregnancy, "Twins or more", 3);
  add(h.diabetes, "Diabetes", 2);
  add(h.chronicHypertension, "High blood pressure before pregnancy", 2);
  add(h.hivPositive, "HIV positive: needs PMTCT care", 2);
  add(h.sickleCellDisease, "Sickle cell disease", 3);

  // From her latest visit
  if (latest) {
    const severe = latest.systolic >= 160 || latest.diastolic >= 110;
    const high = latest.systolic >= 140 || latest.diastolic >= 90;
    add(severe, `Severely high blood pressure (${latest.systolic}/${latest.diastolic})`, 4);
    add(high && !severe, `High blood pressure (${latest.systolic}/${latest.diastolic})`, 3);
    const protein = PROTEIN_ORDER.indexOf(latest.proteinuria);
    add(high && protein >= PROTEIN_ORDER.indexOf("2+"), `Protein in urine (${latest.proteinuria}) with high blood pressure: pre-eclampsia`, 2);
    add(weeks >= 36 && (latest.presentation === "breech" || latest.presentation === "transverse"), `Baby lying ${latest.presentation} (seen at ${latest.gestationWeeks} weeks)`, 2);
    add(latest.reducedFetalMovements, "Baby moving less than usual", 2);
  }
  add(latestHb !== undefined && latestHb < 7, `Severe anaemia (Hb ${latestHb} g/dL)`, 3);
  add(latestHb !== undefined && latestHb >= 7 && latestHb < 11, `Anaemia (Hb ${latestHb} g/dL)`, 1);
  add(sorted.some((v) => v.vaginalBleeding), "Bleeding in this pregnancy", 3);
  add(pregnancy.episodeStatus === "active" && weeks >= 41, `Past her due date (${weeks} weeks)`, 2);

  const score = factors.reduce((sum, f) => sum + f.points, 0);
  const level: RiskLevel = score >= 4 ? "high" : score >= 2 ? "moderate" : "low";
  return { score, level, factors: factors.sort((a, b) => b.points - a.points), advice: RISK_ADVICE[level] };
}
