import { ArrowDown, ArrowUp, Minus } from "lucide-react";
import type { RoundPatient } from "@/lib/data";
import { cn } from "@/lib/utils/cn";
import { formatDateTime } from "@/lib/utils/time";
import { StatusBadge } from "@/components/atoms/status-badge";

const RISK = {
  low: { label: "Low risk", tone: "ok", ring: "border-success/30 bg-success-tint" },
  "low-medium": { label: "Low to medium", tone: "warn", ring: "border-warning/30 bg-warning-tint" },
  medium: { label: "Medium risk", tone: "danger", ring: "border-destructive/30 bg-destructive-tint" },
  high: { label: "High risk", tone: "danger", ring: "border-destructive/50 bg-destructive-tint" },
} as const;

/** The NEWS2 early warning score: total, how it changed, which signs gave points, and what to do. */
export function NewsCard({ news }: { news: RoundPatient["news"] }) {
  const risk = RISK[news.risk];
  const change = news.previous === undefined ? undefined : news.score - news.previous;
  return (
    <section aria-labelledby="news-title" className={cn("rounded-xl border p-4", news.measured ? risk.ring : "bg-muted")}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 id="news-title" className="text-sm font-semibold">
            Early warning score (NEWS2)
          </h3>
          <p className="text-xs text-muted-foreground">{news.at ? `From observations at ${formatDateTime(news.at)}` : "No observations yet"}</p>
        </div>
        {news.measured > 0 && <StatusBadge tone={risk.tone}>{risk.label}</StatusBadge>}
      </div>
      {news.measured === 0 ? (
        <p className="mt-3 text-sm">Take a full set of vital signs to work out the score.</p>
      ) : (
        <>
          <div className="mt-2 flex items-end gap-3">
            <span className="text-4xl leading-none font-bold tabular-nums">{news.score}</span>
            {change !== undefined && (
              <span className={cn("mb-1 inline-flex items-center gap-1 text-sm font-medium", change > 0 ? "text-destructive-foreground" : change < 0 ? "text-success-foreground" : "text-muted-foreground")}>
                {change > 0 ? <ArrowUp aria-hidden className="size-4" /> : change < 0 ? <ArrowDown aria-hidden className="size-4" /> : <Minus aria-hidden className="size-4" />}
                {change === 0 ? "Same as before" : `${change > 0 ? "Up" : "Down"} from ${news.previous}`}
              </span>
            )}
          </div>
          <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
            {news.parts.map((p) => (
              <li key={p.label} className="flex justify-between gap-2">
                <span className="text-muted-foreground">{p.label}</span>
                <span className={cn("tabular-nums", p.points >= 2 && "font-semibold text-destructive-foreground", p.points === 1 && "font-medium")}>
                  {p.value === undefined ? "–" : `${p.value}`} <span className="text-xs text-muted-foreground">+{p.points}</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm font-medium">{news.advice}</p>
          <p className="mt-1 text-xs text-muted-foreground">Assumes room air and an alert patient. Add 2 points for oxygen and 3 for new confusion.</p>
        </>
      )}
    </section>
  );
}
