import type { ReactNode } from "react";

export interface ListRowData {
  id: string;
  primary: ReactNode;
  secondary?: ReactNode;
  aside?: ReactNode;
  /** Optional time column on the left, for schedule-style lists */
  time?: string;
}

/** One line in a short list: optional time, main text, a smaller second line, and something on the right. */
export function ListRow({ primary, secondary, aside, time }: Omit<ListRowData, "id">) {
  return (
    <li className="flex items-center gap-4 px-5 py-3">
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
    </li>
  );
}
