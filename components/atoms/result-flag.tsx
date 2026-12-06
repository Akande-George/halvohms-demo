import type { Interpretation } from "@/lib/types";
import { StatusBadge, type Tone } from "./status-badge";

const FLAGS: Record<Interpretation, { label: string; tone: Tone }> = {
  N: { label: "Normal", tone: "ok" },
  H: { label: "High", tone: "warn" },
  L: { label: "Low", tone: "warn" },
  HH: { label: "Critical high", tone: "danger" },
  LL: { label: "Critical low", tone: "danger" },
  A: { label: "Abnormal", tone: "warn" },
};

/** HL7 abnormal flag shown as a pill: High, Low, Critical high, Abnormal… */
export function ResultFlag({ flag }: { flag?: Interpretation }) {
  if (!flag) return null;
  return <StatusBadge tone={FLAGS[flag].tone}>{FLAGS[flag].label}</StatusBadge>;
}
