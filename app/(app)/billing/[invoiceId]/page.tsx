import { Suspense } from "react";
import { BillSkeleton, BillView } from "@/components/organisms/billing/bill-view";
import { RequirePermission } from "@/components/templates/require-permission";

/** One bill. The bill id comes from the address, so it is read inside <Suspense>. */
export default function BillPage({ params }: PageProps<"/billing/[invoiceId]">) {
  return (
    <Suspense fallback={<BillSkeleton />}>
      {params.then(({ invoiceId }) => (
        <RequirePermission resource="billing">
          <BillView invoiceId={invoiceId} />
        </RequirePermission>
      ))}
    </Suspense>
  );
}
