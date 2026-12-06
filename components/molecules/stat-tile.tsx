import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils/cn";

export type StatTone = "default" | "warn" | "alert";

const CARD: Record<StatTone, string> = {
  default: "",
  warn: "ring-warning/60 bg-warning-tint/40",
  alert: "ring-destructive/35 bg-destructive-tint/50",
};
const BAR: Record<StatTone, string> = { default: "bg-primary", warn: "bg-warning", alert: "bg-destructive" };

/** One headline number on the dashboard, with a coloured edge that says if it needs attention. */
export function StatTile({ label, value, hint, tone = "default", index = 0 }: { label: string; value: string; hint?: string; tone?: StatTone; index?: number }) {
  return (
    <Card className={cn("rise relative gap-0 px-4 py-4", CARD[tone])} style={{ animationDelay: `${index * 45}ms` }}>
      <span aria-hidden className={cn("absolute inset-y-0 left-0 w-1", BAR[tone])} />
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="mt-1.5 text-3xl font-semibold tracking-tight text-foreground">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </Card>
  );
}
