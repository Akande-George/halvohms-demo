"use client";

import { RotateCcw, TriangleAlert } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { isStorageFull, resetDemoData, subscribe } from "@/lib/data";
import { Button } from "@/components/ui/button";

/** The amber "Demo mode, fake data" strip at the top of every page, with the reset button. */
export function DemoBanner() {
  const [stage, setStage] = useState<"idle" | "confirm" | "done">("idle");
  // The browser would not save the demo (its storage is full): it still works, but only until a reload
  const storageFull = useSyncExternalStore(subscribe, isStorageFull, () => false);

  function reset() {
    resetDemoData();
    setStage("done");
    setTimeout(() => setStage("idle"), 3000);
  }

  return (
    <div role="region" aria-label="Demo notice" className="border-b border-warning/60 bg-warning-tint text-warning-foreground print:hidden">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-4 gap-y-1 px-4 py-1 text-xs">
        <p className="flex items-center gap-1.5">
          <TriangleAlert aria-hidden className="size-3.5" />
          <strong className="font-semibold">Demo mode, fake data.</strong>
          <span className="hidden sm:inline">Every person and record here is made up. Changes stay in this browser.</span>
        </p>
        {storageFull && (
          <p role="status" className="font-medium">
            This browser&apos;s storage is full, so changes will be lost when you reload. Clear this site&apos;s data in your browser settings to fix it.
          </p>
        )}
        <div className="ml-auto flex items-center gap-1" aria-live="polite">
          {stage === "idle" && (
            <Button variant="ghost" size="xs" className="text-warning-foreground hover:bg-warning/20 hover:text-warning-foreground" onClick={() => setStage("confirm")}>
              <RotateCcw aria-hidden /> Reset demo data
            </Button>
          )}
          {stage === "confirm" && (
            <>
              <span className="mr-1">Undo every change and start again?</span>
              <Button size="xs" className="bg-warning-foreground text-white hover:bg-warning-foreground/85" onClick={reset}>
                Yes, reset
              </Button>
              <Button variant="ghost" size="xs" className="text-warning-foreground hover:bg-warning/20 hover:text-warning-foreground" onClick={() => setStage("idle")}>
                Cancel
              </Button>
            </>
          )}
          {stage === "done" && <span className="font-medium">Demo data reset.</span>}
        </div>
      </div>
    </div>
  );
}
