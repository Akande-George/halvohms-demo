import { Suspense } from "react";
import { HrDesk, HrSkeleton } from "@/components/organisms/hr/hr-desk";
import { RequirePermission } from "@/components/templates/require-permission";

/**
 * Staff and HR: directory, licences, leave requests and attendance.
 * `?tab=leave` opens a tab directly (used by quick actions).
 */
export default function HrPage({ searchParams }: PageProps<"/hr">) {
  return (
    <Suspense fallback={<HrSkeleton />}>
      {searchParams.then(({ tab }) => (
        <RequirePermission resource="hr">
          <HrDesk initialTab={typeof tab === "string" ? tab : undefined} />
        </RequirePermission>
      ))}
    </Suspense>
  );
}
