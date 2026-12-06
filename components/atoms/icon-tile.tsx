import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils/cn";

export type IconTone = "brand" | "ok" | "warn" | "danger" | "info" | "violet" | "neutral";

const TONES: Record<IconTone, string> = {
  brand: "bg-accent text-primary",
  ok: "bg-success-tint text-success-foreground",
  warn: "bg-warning-tint text-warning-foreground",
  danger: "bg-destructive-tint text-destructive-foreground",
  info: "bg-info-tint text-info-foreground",
  violet: "bg-violet-tint text-violet-foreground",
  neutral: "bg-muted text-muted-foreground",
};

/** A soft coloured square holding an icon, used on stat cards and quick actions. */
export function IconTile({ icon: Icon, tone = "brand", className }: { icon: LucideIcon; tone?: IconTone; className?: string }) {
  return (
    <span aria-hidden className={cn("grid size-11 shrink-0 place-items-center rounded-xl", TONES[tone], className)}>
      <Icon className="size-5" strokeWidth={1.9} />
    </span>
  );
}
