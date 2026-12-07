import { Suspense } from "react";
import {
  RoundSkeleton,
  RoundView,
} from "@/components/organisms/ward-round/round-view";
import { RequirePermission } from "@/components/templates/require-permission";

/** Today's round on one ward. The ward id comes from the address, so it is read inside <Suspense>. */
export default function WardRoundPage({
  params,
}: PageProps<"/wards/round/[wardId]">) {
  return (
    <Suspense fallback={<RoundSkeleton />}>
      {params.then(({ wardId }) => (
        <RequirePermission resource="inpatient">
          <RequirePermission resource="clinical-notes">
            <RoundView wardId={wardId} />
          </RequirePermission>
        </RequirePermission>
      ))}
    </Suspense>
  );
}
