import { Suspense } from "react";
import { RosterDesk, RosterSkeleton } from "@/components/organisms/roster/roster-desk";
import { RequirePermission } from "@/components/templates/require-permission";

/**
 * Roster and on-call: weekly shift grid, on-call nights, swap requests and
 * your own shifts. `?tab=swaps` opens a tab directly.
 */
export default function RosterPage({ searchParams }: PageProps<"/roster">) {
  return (
    <Suspense fallback={<RosterSkeleton />}>
      {searchParams.then(({ tab }) => (
        <RequirePermission resource="roster">
          <RosterDesk initialTab={typeof tab === "string" ? tab : undefined} />
        </RequirePermission>
      ))}
    </Suspense>
  );
}
