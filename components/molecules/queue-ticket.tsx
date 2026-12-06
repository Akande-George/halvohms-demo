import Link from "next/link";
import type { ReactNode } from "react";
import { TriangleAlert } from "lucide-react";
import type { QueueCard } from "@/lib/data";
import type { Interpretation } from "@/lib/types";
import { StatusBadge } from "@/components/atoms/status-badge";
import { cn } from "@/lib/utils/cn";

const SEX: Record<string, string> = { male: "M", female: "F", other: "Other", unknown: "" };

/** A small arrow for an abnormal vital sign (the full word is read by screen readers). */
const ARROW: Record<Interpretation, { mark: string; words: string; className: string }> = {
  N: { mark: "", words: "", className: "" },
  H: { mark: "↑", words: "high", className: "text-warning-foreground" },
  L: { mark: "↓", words: "low", className: "text-warning-foreground" },
  HH: { mark: "↑↑", words: "critically high", className: "text-destructive-foreground" },
  LL: { mark: "↓↓", words: "critically low", className: "text-destructive-foreground" },
  A: { mark: "!", words: "abnormal", className: "text-warning-foreground" },
};

/** How long someone has waited, coloured once it gets long. */
function waitTone(minutes: number) {
  if (minutes >= 90) return "danger" as const;
  if (minutes >= 45) return "warn" as const;
  return "neutral" as const;
}

function waitLabel(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

/** One patient on the queue board: number, who, why, how long, vitals, and the buttons for the next step. */
export function QueueTicket({ card, actions }: { card: QueueCard; actions?: ReactNode }) {
  const emergency = card.encounter.class === "EMER";
  return (
    <article className={cn("rounded-xl border bg-card p-3.5 shadow-soft", emergency && "border-destructive/40 ring-1 ring-destructive/20")} aria-label={`Queue number ${card.appointment.queueNumber}: ${card.patient.name}`}>
      <div className="flex items-start gap-3">
        <span className={cn("grid size-10 shrink-0 place-items-center rounded-lg font-mono text-sm font-semibold", emergency ? "bg-destructive text-white" : "bg-accent text-accent-foreground")}>
          {card.appointment.queueNumber ?? "–"}
        </span>
        <div className="min-w-0 flex-1">
          <Link href={`/patients/${card.patient.id}`} className="block truncate text-sm font-semibold text-foreground hover:text-primary">
            {card.patient.name}
          </Link>
          <p className="text-xs text-muted-foreground">
            {card.patient.age} y {SEX[card.patient.gender]} · {card.doctorName}
          </p>
        </div>
        <StatusBadge tone={waitTone(card.waitingMinutes)} dot={false}>
          {waitLabel(card.waitingMinutes)}
        </StatusBadge>
      </div>

      <p className="mt-2 line-clamp-2 text-sm text-foreground">{card.encounter.reason}</p>

      <div className="mt-2 flex flex-wrap gap-1.5">
        {emergency && <StatusBadge tone="danger">Emergency</StatusBadge>}
        {card.patient.hasAllergies && (
          <StatusBadge tone="danger" dot={false}>
            <TriangleAlert aria-hidden className="size-3" /> Allergy
          </StatusBadge>
        )}
      </div>

      {card.vitals.length > 0 && (
        <dl className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1 rounded-lg bg-muted/60 px-2.5 py-2 text-xs">
          {card.vitals.map((v) => (
            <div key={v.label} className="flex items-center justify-between gap-1">
              <dt className="text-muted-foreground">{v.label}</dt>
              <dd className={cn("font-medium tabular-nums", v.flag && ARROW[v.flag].className)}>
                {v.value}
                {v.flag && v.flag !== "N" && (
                  <>
                    <span aria-hidden> {ARROW[v.flag].mark}</span>
                    <span className="sr-only"> ({ARROW[v.flag].words})</span>
                  </>
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}

      {actions && <div className="mt-3 flex flex-wrap gap-2">{actions}</div>}
    </article>
  );
}
