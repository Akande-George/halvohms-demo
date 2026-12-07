import type { EscalationPlan, RoundDecision, RoundJobOwner } from "@/lib/types";

/** Plain words for the ward round's codes. */
export const DECISION_LABEL: Record<RoundDecision, string> = {
  continue: "Continue current plan",
  "step-up": "Step up care",
  "discharge-soon": "Discharge planned",
  "discharge-today": "Discharge today",
};

export const ESCALATION_LABEL: Record<EscalationPlan, string> = {
  full: "Full escalation, including ICU",
  "ward-based": "Ward-based care only (no ICU)",
  dnacpr: "Do not attempt CPR (DNACPR)",
};

export const OWNER_LABEL: Record<RoundJobOwner, string> = {
  doctor: "Doctor",
  nurse: "Nurse",
  pharmacist: "Pharmacist",
  lab: "Lab",
  physiotherapy: "Physiotherapy",
  dietitian: "Dietitian",
  "social-work": "Social work",
};
