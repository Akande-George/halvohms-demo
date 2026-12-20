import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";

export interface ListRowData {
  id: string;
  primary: ReactNode;
  secondary?: ReactNode;
  aside?: ReactNode;
  /** Optional time column on the left, for schedule-style lists */
  time?: string;
  /** Makes the whole row a button, e.g. to open the dispense window straight from the dashboard */
  onClick?: () => void;
  /** What the button does, for screen readers, e.g. "Dispense for Funmilayo Sani" */
  actionLabel?: string;
}

/** One line in a short list: optional time, main text, a smaller second line, and something on the right. */
export function ListRow({ primary, secondary, aside, time, onClick, actionLabel }: Omit<ListRowData, "id">) {
  const content = (
    <>
      {time && (
        <span className="flex w-14 shrink-0 items-center gap-2 text-xs font-medium text-muted-foreground tabular-nums">
          {time}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm text-foreground">{primary}</div>
        {secondary && <div className="mt-0.5 truncate text-xs text-muted-foreground">{secondary}</div>}
      </div>
      {aside && <div className="shrink-0">{aside}</div>}
      {onClick && <ChevronRight aria-hidden className="size-4 shrink-0 text-faint-foreground" />}
    </>
  );
  if (!onClick) return <li className="flex items-center gap-4 px-5 py-3">{content}</li>;
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className="flex w-full items-center gap-4 px-5 py-3 text-left transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        {/* Said first by screen readers, so the row's details still follow */}
        {actionLabel && <span className="sr-only">{actionLabel}: </span>}
        {content}
      </button>
    </li>
  );
}
