"use client";

import { Activity, Clock, FlaskConical, HeartPulse, Pill, Repeat, ShieldX } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { QualityMeasure } from "@/lib/data";
import { StatTile } from "@/components/molecules/stat-tile";

const ICONS: Record<string, LucideIcon> = {
  waiting: Clock,
  medicines: Pill,
  news2: HeartPulse,
  labs: FlaskConical,
  readmissions: Repeat,
  claims: ShieldX,
};

/** The dashboard measures as tiles, coloured green, amber or red against their targets. */
export function QualityMeasures({ measures }: { measures: QualityMeasure[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {measures.map((m, i) => (
        <li key={m.key}>
          <StatTile icon={ICONS[m.key] ?? Activity} tone={m.tone} label={m.label} value={m.value} hint={m.detail} index={i} />
        </li>
      ))}
    </ul>
  );
}
