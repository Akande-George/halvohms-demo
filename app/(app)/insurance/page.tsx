import { Suspense } from "react";
import { InsuranceDesk, InsuranceSkeleton } from "@/components/organisms/insurance/insurance-desk";
import { RequirePermission } from "@/components/templates/require-permission";

/**
 * Insurance: claims, bills ready to claim, pre-authorisations, eligibility
 * and reconciliation. `?tab=preauth` opens a tab directly (used by quick actions).
 */
export default function InsurancePage({ searchParams }: PageProps<"/insurance">) {
  return (
    <Suspense fallback={<InsuranceSkeleton />}>
      {searchParams.then(({ tab }) => (
        <RequirePermission resource="insurance">
          <InsuranceDesk initialTab={typeof tab === "string" ? tab : undefined} />
        </RequirePermission>
      ))}
    </Suspense>
  );
}
