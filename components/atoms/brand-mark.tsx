import { cn } from "@/lib/utils/cn";

/** The square "AI" logo mark of Al-Iradat Health. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("grid size-8 shrink-0 place-items-center rounded-md bg-primary font-display text-sm font-semibold text-primary-foreground", className)}>
      AI
    </span>
  );
}
