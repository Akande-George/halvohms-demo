import type { PartographEntry } from "@/lib/types";
import { ACTION_LINE_HOURS, ACTIVE_PHASE_CM } from "@/lib/utils/pregnancy";
import { formatTime } from "@/lib/utils/time";

const W = 640;
const H = 280;
const PAD = { left: 44, right: 16, top: 16, bottom: 36 };

/**
 * The cervicograph part of the WHO partograph: cervical dilatation (cm)
 * against hours since admission, with the alert line (1 cm an hour from
 * 4 cm) and the action line 4 hours to its right. Points to the right of
 * the alert line mean labour is slower than expected.
 * Each point has a tooltip; the table under the chart gives the same numbers.
 */
/** Draws a card-coloured outline behind the text, so a line passing under a label does not hide it. */
const HALO = { paintOrder: "stroke", strokeWidth: 4, strokeLinejoin: "round" } as const;

export function PartographChart({ admittedAt, activePhaseAt, entries }: { admittedAt: string; activePhaseAt?: string; entries: PartographEntry[] }) {
  const hoursFrom = (iso: string) => (Date.parse(iso) - Date.parse(admittedAt)) / 3_600_000;
  const lastHour = Math.max(0, ...entries.map((e) => hoursFrom(e.at)));
  const maxHours = Math.max(12, Math.ceil(lastHour) + 2);
  const x = (h: number) => PAD.left + (h / maxHours) * (W - PAD.left - PAD.right);
  const y = (cm: number) => PAD.top + (1 - cm / 10) * (H - PAD.top - PAD.bottom);
  const start = activePhaseAt ? hoursFrom(activePhaseAt) : undefined;
  // Each line rises 1 cm an hour from 4 cm to 10 cm (6 hours), cut off at the chart's right edge
  const line = (from: number) => ({ x1: x(from), y1: y(ACTIVE_PHASE_CM), x2: x(Math.min(maxHours, from + 6)), y2: y(Math.min(10, ACTIVE_PHASE_CM + (maxHours - from))) });
  const alert = start !== undefined ? line(start) : undefined;
  const action = start !== undefined && start + ACTION_LINE_HOURS < maxHours ? line(start + ACTION_LINE_HOURS) : undefined;
  const points = entries.map((e) => ({ e, cx: x(hoursFrom(e.at)), cy: y(e.dilatationCm) }));
  const latest = entries.at(-1);
  const midY = (H - PAD.bottom + PAD.top) / 2;

  return (
    <figure>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full"
        role="img"
        aria-label={`Partograph: cervix ${latest?.dilatationCm ?? 0} cm after ${lastHour.toFixed(1)} hours, ${entries.length} checks. The table below gives each check.`}
      >
        {/* Recessive grid: every 2 cm, hour labels every 2 hours */}
        {[0, 2, 4, 6, 8, 10].map((cm) => (
          <g key={`y${cm}`}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(cm)} y2={y(cm)} className="stroke-border" strokeWidth={1} />
            <text x={PAD.left - 8} y={y(cm) + 4} textAnchor="end" className="fill-muted-foreground text-[11px]">
              {cm}
            </text>
          </g>
        ))}
        {Array.from({ length: Math.floor(maxHours / 2) + 1 }, (_, i) => i * 2).map((h) => (
          <text key={`x${h}`} x={x(h)} y={H - PAD.bottom + 16} textAnchor="middle" className="fill-muted-foreground text-[11px]">
            {h}
          </text>
        ))}
        <text x={(W + PAD.left) / 2} y={H - 4} textAnchor="middle" className="fill-muted-foreground text-[11px]">
          Hours since admission
        </text>
        <text x={12} y={midY} textAnchor="middle" transform={`rotate(-90 12 ${midY})`} className="fill-muted-foreground text-[11px]">
          Cervix (cm)
        </text>

        {alert && (
          <g>
            <line {...alert} className="stroke-warning" strokeWidth={2} strokeDasharray="6 4" />
            <text x={alert.x2 - 4} y={alert.y2 + 14} textAnchor="end" className="fill-foreground stroke-card text-[11px] font-medium" style={HALO}>
              Alert line
            </text>
          </g>
        )}
        {action && (
          <g>
            <line {...action} className="stroke-destructive" strokeWidth={2} strokeDasharray="2 4" />
            <text x={action.x2 - 4} y={action.y2 + 14} textAnchor="end" className="fill-foreground stroke-card text-[11px] font-medium" style={HALO}>
              Action line
            </text>
          </g>
        )}

        {points.length > 1 && <polyline points={points.map((p) => `${p.cx},${p.cy}`).join(" ")} fill="none" className="stroke-primary" strokeWidth={2} strokeLinejoin="round" />}
        {points.map(({ e, cx, cy }) => (
          <g key={e.at}>
            {/* A bigger invisible circle makes the tooltip easy to hit */}
            <circle cx={cx} cy={cy} r={12} fill="transparent">
              <title>{`${formatTime(e.at)}: cervix ${e.dilatationCm} cm, fetal heart ${e.fetalHeartRate}/min, ${e.contractionsPer10Min} contractions in 10 min`}</title>
            </circle>
            <circle cx={cx} cy={cy} r={4.5} className="fill-primary stroke-card" strokeWidth={2} pointerEvents="none" />
          </g>
        ))}
      </svg>
      <figcaption className="mt-1 text-xs text-muted-foreground">Dots show the cervix at each check. Right of the dashed alert line means slower than 1 cm an hour.</figcaption>
    </figure>
  );
}
