import { Skeleton } from "@/components/ui/skeleton";

/** What the server sends first, before the browser loads the demo data. */
export function ShellSkeleton() {
  return (
    <div className="flex min-h-0 flex-1" aria-busy="true" aria-label="Loading">
      <div className="hidden w-[17rem] shrink-0 border-r bg-sidebar p-4 lg:block">
        <Skeleton className="mb-8 h-8 w-40" />
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="mb-3 h-5 w-full" />
        ))}
      </div>
      <div className="flex-1">
        <div className="flex h-[4.25rem] items-center px-8">
          <Skeleton className="h-8 w-64" />
        </div>
        <div className="space-y-4 p-8">
          <Skeleton className="h-8 w-72" />
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-[104px] rounded-xl" />
            ))}
          </div>
          <Skeleton className="h-64" />
        </div>
      </div>
    </div>
  );
}
