import { Suspense } from "react";
import { TheatreBoard } from "@/components/organisms/theatre/theatre-board";
import { RequirePermission } from "@/components/templates/require-permission";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Theatre schedule: operations by day and theatre, team, checklists and notes.
 * The board reads ?date= from the link, so it sits inside <Suspense> (Next.js 16 rule).
 */
export default function TheatrePage() {
  return (
    <RequirePermission resource="theatre">
      <Suspense fallback={<Skeleton className="h-64" />}>
        <TheatreBoard />
      </Suspense>
    </RequirePermission>
  );
}
