/**
 * Plain helpers for clinic injection courses: labels, dose dates and how a
 * dose looks today. No data access, so the seed can use them too.
 */
import type { InjectionCourse, InjectionDose, InjectionSite } from "@/lib/types";
import { addDays, lagosDate } from "@/lib/utils/time";

/** Routes a nurse injects at the clinic. */
export const INJECTION_ROUTES = new Set(["IM", "IV", "SC"]);

export const SITE_LABEL: Record<InjectionSite, string> = {
  "left-deltoid": "Left upper arm (deltoid)",
  "right-deltoid": "Right upper arm (deltoid)",
  "left-gluteal": "Left buttock (gluteal)",
  "right-gluteal": "Right buttock (gluteal)",
  "left-thigh": "Left thigh",
  "right-thigh": "Right thigh",
  abdomen: "Abdomen",
  "left-arm-vein": "Left arm vein (IV)",
  "right-arm-vein": "Right arm vein (IV)",
};

/** "Daily", "Weekly", "Every 4 weeks", "Every 3 days". */
export function everyLabel(days: number): string {
  if (days === 1) return "Daily";
  if (days === 7) return "Weekly";
  if (days % 7 === 0) return `Every ${days / 7} weeks`;
  return `Every ${days} days`;
}

/** The dates of every dose in a course. */
export function courseDates(course: InjectionCourse): string[] {
  return Array.from({ length: course.doses }, (_, i) => addDays(course.firstDate, i * course.everyDays));
}

/** How a dose looks today: given, cancelled, missed (date passed), due today or coming up. */
export type DoseState = "given" | "cancelled" | "missed" | "due" | "upcoming";
export function doseState(dose: Pick<InjectionDose, "doseStatus" | "scheduledDate">, today = lagosDate()): DoseState {
  if (dose.doseStatus !== "scheduled") return dose.doseStatus;
  if (dose.scheduledDate < today) return "missed";
  return dose.scheduledDate === today ? "due" : "upcoming";
}

