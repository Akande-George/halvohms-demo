import type { Tile } from "./tiles";

const TONE: Record<NonNullable<Tile["tone"]>, string> = {
  default: "border-line",
  warn: "border-amber/70 bg-amber-tint/40",
  alert: "border-danger/40 bg-danger-tint/50",
};
const BAR: Record<NonNullable<Tile["tone"]>, string> = { default: "bg-brand", warn: "bg-amber", alert: "bg-danger" };

/** One headline number on the dashboard. */
export function StatTile({ tile, index }: { tile: Tile; index: number }) {
  const tone = tile.tone ?? "default";
  return (
    <div className={`rise relative overflow-hidden rounded-lg border bg-surface p-4 ${TONE[tone]}`} style={{ animationDelay: `${index * 45}ms` }}>
      <span aria-hidden className={`absolute inset-y-0 left-0 w-1 ${BAR[tone]}`} />
      <p className="text-xs font-medium text-ink-soft">{tile.label}</p>
      <p className="mt-1.5 text-3xl font-semibold tracking-tight text-ink">{tile.value}</p>
      {tile.hint && <p className="mt-1 text-xs text-ink-soft">{tile.hint}</p>}
    </div>
  );
}
