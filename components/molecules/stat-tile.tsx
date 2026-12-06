import type { LucideIcon } from "lucide-react";
import { IconTile, type IconTone } from "@/components/atoms/icon-tile";
import { Card } from "@/components/ui/card";

/** One headline number on the dashboard: coloured icon square, big number, label and a hint. */
export function StatTile({ label, value, hint, icon, tone, index = 0 }: { label: string; value: string; hint?: string; icon: LucideIcon; tone: IconTone; index?: number }) {
  return (
    <Card className="rise shadow-soft flex-row items-start gap-4 px-5 py-5 ring-border" style={{ animationDelay: `${index * 45}ms` }}>
      <IconTile icon={icon} tone={tone} />
      <div className="min-w-0">
        <p className="text-[1.65rem] leading-none font-bold tracking-tight text-foreground tabular-nums">{value}</p>
        <p className="mt-1.5 text-sm font-medium text-foreground">{label}</p>
        {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      </div>
    </Card>
  );
}
