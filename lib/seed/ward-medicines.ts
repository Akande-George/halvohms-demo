/**
 * Drug charts for the ward census: each admitted patient gets the usual
 * medicines for their condition, with doses already given since admission
 * and the next ones due, so the ward screens look like a real shift.
 */
import type { Encounter, ID, MedicationAdministration } from "@/lib/types";
import { findDrug } from "@/lib/codes/atc";
import { lagosToIso } from "@/lib/utils/time";
import { dateFromNow, type SeedContext } from "./context";
import { addMarEntries, addPrescription } from "./clinical-helpers";

/** One ward medicine: drug, dose, hours between doses, and course length in days. */
export interface WardMed {
  drug: string;
  dose: string;
  every: 24 | 12 | 8 | 6;
  days: number;
  /** Packs to dispense when one pack covers many doses (insulin vial, syrup bottle) */
  packs?: number;
}

/** Usual round times on Nigerian wards for each frequency. */
const ROUND_TIMES: Record<WardMed["every"], { frequency: string; times: string[] }> = {
  24: { frequency: "Daily", times: ["08:00"] },
  12: { frequency: "BD", times: ["08:00", "20:00"] },
  8: { frequency: "TDS", times: ["06:00", "14:00", "22:00"] },
  6: { frequency: "QDS", times: ["06:00", "12:00", "18:00", "23:59"] },
};

/** True when the patient has an allergy that this drug would trigger (by name or penicillin class). */
function clashes(allergies: { substance: string }[], drugId: string): boolean {
  const drug = findDrug(drugId);
  if (!drug) return true;
  return allergies.some((a) => {
    const s = a.substance.toLowerCase();
    if (s.includes("penicillin") && drug.atcCode.startsWith("J01C")) return true;
    if (s.includes("sulfonamide") && drug.atcCode.startsWith("J01E")) return true;
    return s.slice(0, 5) === drug.genericName.toLowerCase().slice(0, 5);
  });
}

export function chartWardMedicines(ctx: SeedContext, encounter: Encounter, meds: WardMed[], nurseId: ID): void {
  const patient = ctx.db.patients.find((p) => p.id === encounter.patientId)!;
  const admittedAt = Date.parse(encounter.hospitalisation!.admittedAt);
  const now = ctx.now.getTime();
  for (const med of meds) {
    if (clashes(patient.allergies, med.drug)) continue;
    const round = ROUND_TIMES[med.every];
    const perDay = round.times.length;
    const request = addPrescription(ctx, encounter, med.drug, {
      quantity: med.packs ?? perDay * med.days,
      dose: med.dose,
      frequency: round.frequency,
      durationDays: med.days,
      dispensed: true,
      longTerm: true, // stays active for the whole stay
      at: encounter.hospitalisation!.admittedAt,
    });
    // Doses from admission until tomorrow night, within the course length
    const end = Math.min(admittedAt + med.days * 86_400_000, now + 24 * 3_600_000);
    const doses: [string, MedicationAdministration["adminStatus"]][] = [];
    for (let day = -8; day <= 1; day++) {
      for (const time of round.times) {
        const at = lagosToIso(dateFromNow(ctx, day), time);
        const t = Date.parse(at);
        if (t < admittedAt || t > end) continue;
        // More than an hour ago: given (now and then refused); otherwise still due
        doses.push([at, t < now - 3_600_000 ? (ctx.rng.chance(0.04) ? "refused" : "given") : "due"]);
      }
    }
    addMarEntries(ctx, encounter, request, doses, nurseId);
  }
}
