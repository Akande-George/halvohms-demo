import { cn } from "@/lib/utils/cn";

/** Classes for a tab on a work board (pharmacy, billing): pill shaped, tinted when active. */
export const BOARD_TAB = "h-9 gap-2 rounded-lg px-3.5 data-[state=active]:bg-accent data-[state=active]:text-accent-foreground data-[state=active]:shadow-none";

/** The small number bubble on a tab. `alert` turns it red. */
export function TabCount({ n, alert }: { n: number; alert?: boolean }) {
  return <span className={cn("grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-xs font-semibold tabular-nums", alert ? "bg-destructive text-white" : "bg-muted")}>{n}</span>;
}
