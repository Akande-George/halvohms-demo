import { Suspense } from "react";
import { AuditDesk } from "@/components/organisms/admin/audit-desk";
import { RequirePermission } from "@/components/templates/require-permission";

/** Audit log viewer. `?filter=break-glass` shows only emergency access. */
export default function AuditPage({ searchParams }: PageProps<"/admin/audit">) {
  return (
    <Suspense>
      {searchParams.then(({ filter }) => (
        <RequirePermission resource="audit-log">
          <AuditDesk initialBreakGlass={filter === "break-glass"} />
        </RequirePermission>
      ))}
    </Suspense>
  );
}
