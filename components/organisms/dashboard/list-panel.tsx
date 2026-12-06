import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { ListRow, type ListRowData } from "@/components/molecules/list-row";
import { PanelCard } from "@/components/molecules/panel-card";

/** A dashboard panel holding a short list, with empty and error states built in. */
export function ListPanel({ title, description, rows, error, empty, more, viewAll }: { title: string; description?: string; rows: ListRowData[] | undefined; error?: Error | null; empty: string; more?: number; viewAll?: { href: string; label?: string } }) {
  return (
    <PanelCard title={title} description={description} viewAll={viewAll}>
      {error ? (
        <div className="px-5 pb-5">
          <ErrorState error={error} />
        </div>
      ) : !rows || rows.length === 0 ? (
        <EmptyState title={empty} />
      ) : (
        <ul className="divide-y border-t">
          {rows.map(({ id, ...row }) => (
            <ListRow key={id} {...row} />
          ))}
        </ul>
      )}
      {!!more && more > 0 && <p className="mt-auto border-t px-5 py-3 text-xs text-muted-foreground">and {more} more</p>}
    </PanelCard>
  );
}
