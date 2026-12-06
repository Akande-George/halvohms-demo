import { CircleCheck, OctagonX, TriangleAlert } from "lucide-react";
import type { RosterConflict } from "@/lib/data";
import { StatusBadge } from "@/components/atoms/status-badge";
import { PanelCard } from "@/components/molecules/panel-card";
import { CONFLICT_KIND } from "./status-labels";

/** Everything wrong with this week's roster, problems first. */
export function ConflictsPanel({ conflicts }: { conflicts: RosterConflict[] }) {
  return (
    <PanelCard title="Conflicts this week" description="Red ones must be fixed. Amber ones were allowed with a reason, or need one.">
      {conflicts.length === 0 ? (
        <p className="flex items-center gap-2 border-t px-5 py-4 text-sm text-success-foreground">
          <CircleCheck aria-hidden className="size-4" /> No conflicts this week.
        </p>
      ) : (
        <ul className="divide-y border-t">
          {conflicts.map((c, i) => (
            <li key={`${c.kind}-${c.practitionerId}-${c.date}-${i}`} className="flex items-start gap-3 px-5 py-3 text-sm">
              {c.severity === "block" ? <OctagonX aria-hidden className="mt-0.5 size-4 shrink-0 text-destructive" /> : <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warning-foreground" />}
              <span className="min-w-0 flex-1">{c.message}</span>
              <StatusBadge tone={c.severity === "block" ? "danger" : "warn"} dot={false}>
                {CONFLICT_KIND[c.kind]}
              </StatusBadge>
            </li>
          ))}
        </ul>
      )}
    </PanelCard>
  );
}
