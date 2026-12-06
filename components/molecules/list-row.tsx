import type { ReactNode } from "react";

export interface ListRowData {
  id: string;
  primary: ReactNode;
  secondary?: ReactNode;
  aside?: ReactNode;
}

/** One line in a short list: main text, a smaller second line, and something on the right. */
export function ListRow({ primary, secondary, aside }: Omit<ListRowData, "id">) {
  return (
    <li className="flex items-center gap-3 px-4 py-2.5">
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm text-foreground">{primary}</div>
        {secondary && <div className="mt-0.5 truncate text-xs text-muted-foreground">{secondary}</div>}
      </div>
      {aside && <div className="shrink-0">{aside}</div>}
    </li>
  );
}
