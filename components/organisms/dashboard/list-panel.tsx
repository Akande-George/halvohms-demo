import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { ListRow, type ListRowData } from "@/components/molecules/list-row";
import { PanelCard } from "@/components/molecules/panel-card";

/** A dashboard panel holding a short list, with empty and error states built in. */
export function ListPanel({ title, description, rows, error, empty, more }: { title: string; description?: string; rows: ListRowData[] | undefined; error?: Error | null; empty: string; more?: number }) {
  return (
    <PanelCard title={title} description={description}>
      {error ? (
        <div className="p-4">
          <ErrorState error={error} />
        </div>
      ) : !rows || rows.length === 0 ? (
        <EmptyState title={empty} />
      ) : (
        <ul className="divide-y">
          {rows.map(({ id, ...row }) => (
            <ListRow key={id} {...row} />
          ))}
        </ul>
      )}
      {!!more && more > 0 && <p className="mt-auto border-t px-4 py-2 text-xs text-muted-foreground">and {more} more</p>}
    </PanelCard>
  );
}
