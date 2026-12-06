import { Suspense } from "react";
import { StaffProfileSkeleton, StaffProfileView } from "@/components/organisms/hr/staff-profile";
import { RequirePermission } from "@/components/templates/require-permission";

/** One staff member's record. The id comes from the address, so it is read inside <Suspense>. */
export default function StaffProfilePage({ params }: PageProps<"/hr/staff/[staffId]">) {
  return (
    <Suspense fallback={<StaffProfileSkeleton />}>
      {params.then(({ staffId }) => (
        <RequirePermission resource="hr">
          <StaffProfileView staffId={staffId} />
        </RequirePermission>
      ))}
    </Suspense>
  );
}
