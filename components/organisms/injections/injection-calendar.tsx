"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { DoseRow } from "@/lib/data";
import { lagosDate } from "@/lib/utils/time";
import { cn } from "@/lib/utils/cn";
import { Button } from "@/components/ui/button";
import { DOSE_STATE } from "./dose-tone";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const pad = (n: number) => String(n).padStart(2, "0");

/** "2026-12" → "December 2026" */
function monthName(month: string): string {
  return new Date(`${month}-01T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
}
function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}

/**
 * A month calendar of one injection course. Each dose day is coloured by what
 * happened (given, due, missed, coming up) and says so in words for screen readers.
 */
export function InjectionCalendar({ doses }: { doses: DoseRow[] }) {
  const today = lagosDate();
  // Start on the month of the next dose to give, or this month
  const next = doses.find((d) => d.state === "due" || d.state === "missed" || d.state === "upcoming");
  const [month, setMonth] = useState((next?.dose.scheduledDate ?? today).slice(0, 7));
  const byDate = new Map(doses.map((d) => [d.dose.scheduledDate, d]));
  const months = doses.map((d) => d.dose.scheduledDate.slice(0, 7));

  const [y, m] = month.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  // Monday-first: how many blank cells before the 1st
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const cells = [...Array.from({ length: lead }, () => null), ...Array.from({ length: daysInMonth }, (_, i) => `${month}-${pad(i + 1)}`)];

  return (
    <div className="rounded-xl border p-3">
      <div className="mb-2 flex items-center justify-between">
        <Button variant="ghost" size="icon" aria-label="Previous month" disabled={month <= months[0]} onClick={() => setMonth(shiftMonth(month, -1))}>
          <ChevronLeft aria-hidden />
        </Button>
        <p className="text-sm font-semibold" aria-live="polite">
          {monthName(month)}
        </p>
        <Button variant="ghost" size="icon" aria-label="Next month" disabled={month >= months[months.length - 1]} onClick={() => setMonth(shiftMonth(month, 1))}>
          <ChevronRight aria-hidden />
        </Button>
      </div>
      <div role="grid" aria-label={`Injections in ${monthName(month)}`} className="grid grid-cols-7 gap-1 text-center text-xs">
        {WEEKDAYS.map((w) => (
          <div key={w} role="columnheader" className="py-1 font-medium text-muted-foreground">
            {w}
          </div>
        ))}
        {cells.map((date, i) => {
          if (!date) return <div key={`blank-${i}`} aria-hidden />;
          const row = byDate.get(date);
          const style = row ? DOSE_STATE[row.state] : undefined;
          const label = row ? `${Number(date.slice(8))} ${monthName(month)}: dose ${row.dose.doseNumber}, ${style!.label.toLowerCase()}` : undefined;
          return (
            <div
              key={date}
              role="gridcell"
              aria-label={label}
              title={label}
              className={cn("mx-auto flex size-8 items-center justify-center rounded-full", style?.cell, !row && date === today && "ring-1 ring-foreground/40", !row && "text-muted-foreground")}
            >
              {Number(date.slice(8))}
            </div>
          );
        })}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground" aria-label="Key">
        {(["given", "due", "missed", "upcoming"] as const).map((s) => (
          <li key={s} className="flex items-center gap-1.5">
            <span aria-hidden className={cn("inline-block size-3 rounded-full", DOSE_STATE[s].cell)} />
            {DOSE_STATE[s].label}
          </li>
        ))}
      </ul>
    </div>
  );
}
