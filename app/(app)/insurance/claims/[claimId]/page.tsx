import { Suspense } from "react";
import { ClaimSkeleton, ClaimView } from "@/components/organisms/insurance/claim-view";
import { RequirePermission } from "@/components/templates/require-permission";

/** One claim. The claim id comes from the address, so it is read inside <Suspense>. */
export default function ClaimPage({ params }: PageProps<"/insurance/claims/[claimId]">) {
  return (
    <Suspense fallback={<ClaimSkeleton />}>
      {params.then(({ claimId }) => (
        <RequirePermission resource="claims">
          <ClaimView claimId={claimId} />
        </RequirePermission>
      ))}
    </Suspense>
  );
}
