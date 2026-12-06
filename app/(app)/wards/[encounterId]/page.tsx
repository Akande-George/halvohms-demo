import { Suspense } from "react";
import { InpatientSkeleton, InpatientView } from "@/components/organisms/wards/inpatient-view";
import { RequirePermission } from "@/components/templates/require-permission";

/** One admitted patient. The admission id comes from the address, so it is read inside <Suspense>. */
export default function InpatientPage({ params }: PageProps<"/wards/[encounterId]">) {
  return (
    <Suspense fallback={<InpatientSkeleton />}>
      {params.then(({ encounterId }) => (
        <RequirePermission resource="inpatient">
          <InpatientView encounterId={encounterId} />
        </RequirePermission>
      ))}
    </Suspense>
  );
}
