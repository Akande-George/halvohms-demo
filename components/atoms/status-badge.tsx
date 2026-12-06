import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils/cn";

/** What a badge means, not what colour it is. */
export type Tone = "neutral" | "brand" | "ok" | "warn" | "danger";

const TONES: Record<Tone, string> = {
  neutral: "border-border bg-muted text-muted-foreground",
  brand: "border-primary/20 bg-accent text-accent-foreground",
  ok: "border-success/20 bg-success-tint text-success",
  warn: "border-warning/50 bg-warning-tint text-warning-foreground",
  danger: "border-destructive/20 bg-destructive-tint text-destructive",
};

/** A shadcn Badge in one of our status colours. */
export function StatusBadge({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <Badge variant="outline" className={cn(TONES[tone], className)}>
      {children}
    </Badge>
  );
}
