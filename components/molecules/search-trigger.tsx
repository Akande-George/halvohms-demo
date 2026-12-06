import { Search } from "lucide-react";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import { cn } from "@/lib/utils/cn";

/** Looks like a search box; opens the command palette (also ⌘K / Ctrl K). */
export function SearchTrigger({ onOpen, className }: { onOpen: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn("flex h-10 w-full items-center gap-2 rounded-xl border bg-card px-3 text-sm text-faint-foreground shadow-soft transition hover:border-input", className)}
    >
      <Search aria-hidden className="size-4" />
      <span className="flex-1 truncate text-left">Search pages and actions…</span>
      <KbdGroup className="hidden sm:inline-flex">
        <Kbd>⌘</Kbd>
        <Kbd>K</Kbd>
      </KbdGroup>
    </button>
  );
}
