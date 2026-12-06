import { cn } from "@/lib/utils/cn";

/** Small count next to a menu item, e.g. "12" waiting in the queue. Shows 99+ above 99. */
export function CountBadge({ count, tone = "brand", className }: { count: number; tone?: "brand" | "danger"; className?: string }) {
  if (count <= 0) return null;
  return (
    <span
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded-md px-1.5 text-[11px] font-semibold tabular-nums",
        tone === "danger" ? "bg-destructive text-white" : "bg-accent text-accent-foreground",
        className,
      )}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}
