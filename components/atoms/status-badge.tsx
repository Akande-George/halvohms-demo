import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils/cn";

/** What a badge means, not what colour it is. */
export type Tone = "neutral" | "brand" | "ok" | "warn" | "danger" | "info";

const TONES: Record<Tone, { pill: string; dot: string }> = {
  neutral: { pill: "border-border bg-muted text-muted-foreground", dot: "bg-faint-foreground" },
  brand: { pill: "border-primary/15 bg-accent text-accent-foreground", dot: "bg-primary" },
  ok: { pill: "border-success/20 bg-success-tint text-success-foreground", dot: "bg-success" },
  warn: { pill: "border-warning/30 bg-warning-tint text-warning-foreground", dot: "bg-warning" },
  danger: { pill: "border-destructive/20 bg-destructive-tint text-destructive-foreground", dot: "bg-destructive" },
  info: { pill: "border-info/20 bg-info-tint text-info-foreground", dot: "bg-info" },
};

/** A soft pastel status pill with a coloured dot, like "• Ready for doctor". */
export function StatusBadge({ tone = "neutral", dot = true, children, className }: { tone?: Tone; dot?: boolean; children: ReactNode; className?: string }) {
  return (
    <Badge variant="outline" className={cn("h-6 rounded-full px-2.5 font-medium", TONES[tone].pill, className)}>
      {dot && <span aria-hidden className={cn("size-1.5 rounded-full", TONES[tone].dot)} />}
      {children}
    </Badge>
  );
}
