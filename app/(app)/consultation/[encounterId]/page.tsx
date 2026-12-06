import { Suspense } from "react";
import { ConsultationSkeleton, ConsultationView } from "@/components/organisms/consultation/consultation-view";
import { RequirePermission } from "@/components/templates/require-permission";

/**
 * The consultation screen for one visit. The visit id comes from the
 * address, so it is read inside <Suspense> (Next.js 16 Cache Components).
 */
export default function ConsultationPage({ params }: PageProps<"/consultation/[encounterId]">) {
  return (
    <Suspense fallback={<ConsultationSkeleton />}>
      {params.then(({ encounterId }) => (
        <RequirePermission resource="clinical-notes">
          <ConsultationView encounterId={encounterId} />
        </RequirePermission>
      ))}
    </Suspense>
  );
}
