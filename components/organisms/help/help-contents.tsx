"use client";

import { useState } from "react";
import { ChevronDown, ListTree } from "lucide-react";
import { HELP_AREAS } from "@/lib/help/topics";
import type { HelpTopic } from "@/lib/help/types";
import { cn } from "@/lib/utils/cn";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/**
 * The guide's table of contents: each area with its topics as #links.
 * Clicking a link opens that topic (even if it was closed while the address already named it)
 * and changes the address hash so the link can be copied.
 * Only the topics passed in are listed, so it follows the search and the role filter.
 */
export function HelpContents({ topics, activeId, forceOpen, openAreas, onToggleArea, onOpenTopic, onPick }: { topics: HelpTopic[]; activeId: string; forceOpen: boolean; openAreas: Set<string>; onToggleArea: (area: string) => void; onOpenTopic: (id: string) => void; onPick?: () => void }) {
  const areas = HELP_AREAS.map((area) => ({ area, items: topics.filter((t) => t.area === area) })).filter((a) => a.items.length > 0);

  return (
    <nav aria-label="Guide contents">
      <p className="mb-2 px-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Contents</p>
      {areas.length === 0 ? (
        <p className="px-2 text-sm text-muted-foreground">No topics match</p>
      ) : (
        <ul className="space-y-1">
          {areas.map(({ area, items }) => {
            // Everything starts collapsed. Scrolling never opens an area; it only marks the area being read.
            const open = forceOpen || openAreas.has(area);
            const reading = items.some((t) => t.id === activeId);
            return (
              <li key={area}>
                <button
                  type="button"
                  aria-expanded={open}
                  aria-current={reading ? "true" : undefined}
                  // While a search is typed every matching area is shown, so folding is paused.
                  // The reader's own open areas are kept and come back when the search is cleared.
                  disabled={forceOpen}
                  title={forceOpen ? "Clear the search to fold areas" : undefined}
                  onClick={() => onToggleArea(area)}
                  className={cn("flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm font-semibold outline-none hover:bg-muted disabled:hover:bg-transparent focus-visible:ring-2 focus-visible:ring-ring", reading ? "text-primary" : "text-foreground")}
                >
                  <ChevronDown aria-hidden className={cn("size-4 shrink-0 text-muted-foreground transition-transform", !open && "-rotate-90")} />
                  <span className="min-w-0 flex-1">{area}</span>
                  <span className="text-xs font-normal text-muted-foreground">{items.length}</span>
                </button>
                {open && (
                  <ul className="mt-0.5 ml-4 space-y-0.5 border-l pl-2">
                    {items.map((t) => (
                      <li key={t.id}>
                        <a
                          href={`#${t.id}`}
                          onClick={() => {
                            onOpenTopic(t.id);
                            onPick?.();
                          }}
                          aria-current={t.id === activeId ? "true" : undefined}
                          className={cn(
                            "block rounded-md px-2 py-1 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            t.id === activeId ? "bg-primary/10 font-semibold text-primary" : "text-foreground/80 hover:bg-muted hover:text-foreground",
                          )}
                        >
                          {t.title}
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </nav>
  );
}

/** Below the lg breakpoint there is no side column: this button opens the same list in a box. */
export function HelpJumpButton({ topics, activeId, forceOpen, openAreas, onToggleArea, onOpenTopic }: { topics: HelpTopic[]; activeId: string; forceOpen: boolean; openAreas: Set<string>; onToggleArea: (area: string) => void; onOpenTopic: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="outline" className="w-full justify-start lg:hidden" onClick={() => setOpen(true)}>
        <ListTree aria-hidden /> Jump to a topic
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85svh] overflow-y-auto rounded-2xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Jump to a topic</DialogTitle>
            <DialogDescription>Pick a topic to open it in the guide.</DialogDescription>
          </DialogHeader>
          <HelpContents topics={topics} activeId={activeId} forceOpen={forceOpen} openAreas={openAreas} onToggleArea={onToggleArea} onOpenTopic={onOpenTopic} onPick={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}
