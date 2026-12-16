"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { BedDouble, FileText, FlaskConical, HeartPulse, History, Pill, Stethoscope, Tags, type LucideIcon } from "lucide-react";
import { buildTimeline, TIMELINE_KINDS, type PatientChart, type TimelineKind } from "@/lib/data";
import { formatDate, formatTime, lagosDate } from "@/lib/utils/time";
import { cn } from "@/lib/utils/cn";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { Card } from "@/components/ui/card";
import { RichText } from "@/components/ui/rich-text";

const ICON: Record<TimelineKind, LucideIcon> = {
  visit: Stethoscope,
  admission: BedDouble,
  vitals: HeartPulse,
  diagnosis: Tags,
  result: FlaskConical,
  medicine: Pill,
  document: FileText,
};

/** Every visit, reading, diagnosis, result, medicine and document on one dated line. */
export function TimelineTab({ chart, canOpenVisits }: { chart: PatientChart; canOpenVisits: boolean }) {
  const all = useMemo(() => buildTimeline(chart), [chart]);
  const [hidden, setHidden] = useState<Set<TimelineKind>>(new Set());
  const kinds = (Object.keys(TIMELINE_KINDS) as TimelineKind[]).filter((k) => all.some((i) => i.kind === k));
  const items = all.filter((i) => !hidden.has(i.kind));

  // Group by day in Lagos time
  const days: { day: string; items: typeof items }[] = [];
  for (const item of items) {
    const day = lagosDate(item.at);
    const last = days.at(-1);
    if (last?.day === day) last.items.push(item);
    else days.push({ day, items: [item] });
  }

  const toggle = (k: TimelineKind) =>
    setHidden((h) => {
      const next = new Set(h);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });

  if (all.length === 0) {
    return (
      <Card className="shadow-soft ring-border">
        <EmptyState icon={History} title="Nothing in the record yet">
          Visits, vital signs, results and medicines appear here as they happen.
        </EmptyState>
      </Card>
    );
  }

  return (
    <Card className="shadow-soft gap-0 p-0 ring-border">
      <div role="group" aria-label="Show on the timeline" className="flex flex-wrap gap-1.5 border-b px-5 py-3">
        {kinds.map((k) => (
          <button key={k} type="button" aria-pressed={!hidden.has(k)} onClick={() => toggle(k)} className={cn("h-8 rounded-full border px-3 text-xs font-medium", hidden.has(k) ? "text-muted-foreground" : "border-primary/25 bg-accent text-accent-foreground")}>
            {TIMELINE_KINDS[k]} ({all.filter((i) => i.kind === k).length})
          </button>
        ))}
      </div>
      {items.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-muted-foreground">Everything is filtered out. Turn a type back on above.</p>
      ) : (
        <ol className="px-5 py-4">
          {days.map(({ day, items: dayItems }) => (
            <li key={day} className="mb-4 last:mb-0">
              <h3 className="sticky top-0 z-[1] mb-2 bg-card py-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{formatDate(day)}</h3>
              <ol className="ml-2 border-l pl-5">
                {dayItems.map((item) => {
                  const Icon = ICON[item.kind];
                  const title = canOpenVisits && item.href ? (
                    <Link href={item.href} className="font-medium text-foreground underline-offset-4 hover:underline">
                      {item.title}
                    </Link>
                  ) : (
                    <span className="font-medium text-foreground">{item.title}</span>
                  );
                  return (
                    <li key={item.id} className="relative pb-3 last:pb-0">
                      <span aria-hidden className={cn("absolute top-0.5 -left-[2.05rem] grid size-6 place-items-center rounded-full ring-4 ring-card", item.flagged ? "bg-destructive-tint text-destructive-foreground" : "bg-accent text-primary")}>
                        <Icon className="size-3.5" />
                      </span>
                      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                        <span className="text-xs text-muted-foreground tabular-nums">{formatTime(item.at)}</span>
                        {title}
                        {item.flagged && <StatusBadge tone="danger">Abnormal</StatusBadge>}
                      </p>
                      {/* The detail can be a rich text note (visit assessment, imaging conclusion) */}
                      <RichText value={item.detail} className="mt-0.5 text-sm text-muted-foreground" />
                      <p className="mt-0.5 text-xs text-faint-foreground">
                        {[chart.names[item.facilityId], item.byId ? chart.names[item.byId] : undefined].filter(Boolean).join(" · ")}
                      </p>
                    </li>
                  );
                })}
              </ol>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
