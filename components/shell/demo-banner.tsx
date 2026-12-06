"use client";

import { RotateCcw, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { resetDemoData } from "@/lib/data";

/** The amber "Demo mode, fake data" strip at the top of every page, with the reset button. */
export function DemoBanner() {
  const [stage, setStage] = useState<"idle" | "confirm" | "done">("idle");

  function reset() {
    resetDemoData();
    setStage("done");
    setTimeout(() => setStage("idle"), 3000);
  }

  return (
    <div role="region" aria-label="Demo notice" className="border-b border-amber/60 bg-amber-tint text-amber-ink">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-4 gap-y-1 px-4 py-1.5 text-xs">
        <p className="flex items-center gap-1.5">
          <TriangleAlert aria-hidden className="size-3.5" />
          <strong className="font-semibold">Demo mode, fake data.</strong>
          <span className="hidden sm:inline">Every person and record here is made up. Changes stay in this browser.</span>
        </p>
        <div className="ml-auto flex items-center gap-2" aria-live="polite">
          {stage === "idle" && (
            <button type="button" onClick={() => setStage("confirm")} className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium underline-offset-2 hover:underline">
              <RotateCcw aria-hidden className="size-3" /> Reset demo data
            </button>
          )}
          {stage === "confirm" && (
            <>
              <span>Undo every change and start again?</span>
              <button type="button" onClick={reset} className="rounded bg-amber-ink px-2 py-0.5 font-medium text-white hover:bg-[#5c3a00]">
                Yes, reset
              </button>
              <button type="button" onClick={() => setStage("idle")} className="rounded px-2 py-0.5 font-medium hover:underline">
                Cancel
              </button>
            </>
          )}
          {stage === "done" && <span className="font-medium">Demo data reset.</span>}
        </div>
      </div>
    </div>
  );
}
