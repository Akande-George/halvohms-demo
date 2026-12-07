import { Suspense } from "react";
import { PregnancyView } from "@/components/organisms/maternity/pregnancy-view";
import { RequirePermission } from "@/components/templates/require-permission";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * One pregnancy. The id in the address is only known when someone opens
 * it, so it is read inside <Suspense> (required by Next.js 16 Cache Components).
 */
export default function PregnancyPage({ params }: PageProps<"/maternity/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-72 rounded-xl" />}>
      {params.then(({ id }) => (
        <RequirePermission resource="maternity">
          <PregnancyView pregnancyId={id} />
        </RequirePermission>
      ))}
    </Suspense>
  );
}
