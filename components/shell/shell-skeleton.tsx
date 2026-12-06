import { Skeleton } from "@/components/ui/states";

/** What the server sends first, before the browser loads the demo data. */
export function ShellSkeleton() {
  return (
    <div className="flex flex-1" aria-busy="true" aria-label="Loading">
      <div className="hidden w-64 shrink-0 border-r border-line bg-surface p-4 lg:block">
        <Skeleton className="mb-8 h-8 w-40" />
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="mb-3 h-5 w-full" />
        ))}
      </div>
      <div className="flex-1">
        <div className="flex h-14 items-center border-b border-line bg-surface px-6">
          <Skeleton className="h-8 w-64" />
        </div>
        <div className="space-y-4 p-8">
          <Skeleton className="h-8 w-72" />
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-28" />
            ))}
          </div>
          <Skeleton className="h-64" />
        </div>
      </div>
    </div>
  );
}
