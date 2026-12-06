import type { ReactNode } from "react";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState, ErrorState } from "@/components/ui/states";

export interface ListRow {
  id: string;
  primary: ReactNode;
  secondary?: ReactNode;
  aside?: ReactNode;
}

/** A dashboard card with a short list in it, plus empty and error states. */
export function ListPanel({ title, description, rows, error, empty, more }: { title: string; description?: string; rows: ListRow[] | undefined; error?: Error | null; empty: string; more?: number }) {
  return (
    <Card className="rise flex flex-col">
      <CardHeader title={title} description={description} />
      {error ? (
        <div className="p-4">
          <ErrorState error={error} />
        </div>
      ) : !rows || rows.length === 0 ? (
        <EmptyState title={empty} />
      ) : (
        <ul className="divide-y divide-line">
          {rows.map((row) => (
            <li key={row.id} className="flex items-center gap-3 px-4 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm text-ink">{row.primary}</div>
                {row.secondary && <div className="mt-0.5 truncate text-xs text-ink-soft">{row.secondary}</div>}
              </div>
              {row.aside && <div className="shrink-0">{row.aside}</div>}
            </li>
          ))}
        </ul>
      )}
      {!!more && more > 0 && <p className="mt-auto border-t border-line px-4 py-2 text-xs text-ink-soft">and {more} more</p>}
    </Card>
  );
}
