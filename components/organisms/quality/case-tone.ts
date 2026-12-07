import type { QualityCase } from "@/lib/types";
import type { Tone } from "@/components/atoms/status-badge";

/** Badge colour for a case: severe open cases stand out; closed ones are calm. */
export function caseTone(c: QualityCase): Tone {
  if (c.caseStatus === "closed") return "ok";
  if (c.severity === "severe") return "danger";
  return c.caseStatus === "assigned" ? "info" : "warn";
}
