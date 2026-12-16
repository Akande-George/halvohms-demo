import type { ReactNode } from "react";
import type { LineView } from "@/lib/data";
import { cn } from "@/lib/utils/cn";
import { CodeChip } from "@/components/atoms/code-chip";
import { StatusBadge, type Tone } from "@/components/atoms/status-badge";
import { Card } from "@/components/ui/card";

/**
 * A stock request (requisition or transfer): number, status, who and when,
 * the items with what the store holds now, and action buttons.
 */
export function RequestCard({
  number,
  status,
  title,
  meta,
  lines,
  showStock,
  highlight,
  note,
  actions,
}: {
  number: string;
  status: { label: string; tone: Tone };
  title: ReactNode;
  meta: ReactNode;
  lines: LineView[];
  /** Show "in stock" against each line (while the request is still to be filled) */
  showStock: boolean;
  /** Ring the card when it is waiting for this user */
  highlight?: boolean;
  note?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <Card className={cn("shadow-soft h-full gap-3 p-4 ring-border", highlight && "ring-primary/50")}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 font-semibold">
            <CodeChip>{number}</CodeChip> {title}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">{meta}</p>
        </div>
        <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
      </div>

      <ul className="divide-y rounded-lg border text-sm">
        {lines.map((l) => {
          const short = showStock && l.inStock < l.quantity;
          return (
            <li key={l.itemId} className="flex items-center justify-between gap-3 px-3 py-2">
              <span className="min-w-0">{l.name}</span>
              <span className="shrink-0 text-right font-mono tabular-nums">
                × {l.quantity}
                {showStock && (
                  <span className={cn("block font-sans text-xs", short ? "font-medium text-destructive-foreground" : "text-muted-foreground")}>
                    {short ? `Only ${l.inStock} in stock` : `${l.inStock} in stock`}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ul>

      {/* A div, not a p: the note can be rich text, which renders block elements */}
      {note && <div className="text-sm text-muted-foreground">{note}</div>}
      {actions && <div className="mt-auto flex flex-wrap gap-2">{actions}</div>}
    </Card>
  );
}
