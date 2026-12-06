import type { Interpretation } from "@/lib/types";
import { cn } from "@/lib/utils/cn";

/** One latest vital sign: label, value with unit, and when it was taken. Abnormal values are coloured. */
export function VitalTile({ label, value, unit, flag, when }: { label: string; value: string; unit: string; flag?: Interpretation; when: string }) {
  const abnormal = flag && flag !== "N";
  const critical = flag === "HH" || flag === "LL";
  return (
    <div className={cn("rounded-xl border p-3", critical ? "border-destructive/30 bg-destructive-tint" : abnormal ? "border-warning/40 bg-warning-tint" : "bg-card")}>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn("mt-1 text-xl font-bold tracking-tight tabular-nums", critical ? "text-destructive-foreground" : abnormal ? "text-warning-foreground" : "text-foreground")}>
        {value} <span className="text-xs font-medium text-muted-foreground">{unit}</span>
      </p>
      <p className="mt-0.5 text-[11px] text-muted-foreground">
        {abnormal ? (flag === "H" || flag === "HH" ? "High · " : flag === "A" ? "Abnormal · " : "Low · ") : ""}
        {when}
      </p>
    </div>
  );
}
