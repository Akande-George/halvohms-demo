import { ReportsDesk } from "@/components/organisms/admin/reports-desk";
import { RequirePermission } from "@/components/templates/require-permission";

/** Cross-facility reports, following the facility switcher. */
export default function ReportsPage() {
  return (
    <RequirePermission resource="reports">
      <ReportsDesk />
    </RequirePermission>
  );
}
