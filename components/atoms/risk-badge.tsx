import { StatusBadge } from "@/components/atoms/status-badge";

type RiskLevel = "low" | "moderate" | "high";

const TONE = { low: "ok", moderate: "warn", high: "danger" } as const;
const LABEL = { low: "Low risk", moderate: "Moderate risk", high: "High risk" } as const;

/** Antenatal risk as a pill: always says the level in words, never colour alone. */
export function RiskBadge({ level, score }: { level: RiskLevel; score?: number }) {
  return (
    <StatusBadge tone={TONE[level]}>
      {LABEL[level]}
      {score !== undefined && <span className="tabular-nums opacity-80">· {score}</span>}
    </StatusBadge>
  );
}
