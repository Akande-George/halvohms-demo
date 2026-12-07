import { MaternityBoard } from "@/components/organisms/maternity/maternity-board";
import { RequirePermission } from "@/components/templates/require-permission";

/** Maternity: antenatal register, labour ward and recent births. */
export default function MaternityPage() {
  return (
    <RequirePermission resource="maternity">
      <MaternityBoard />
    </RequirePermission>
  );
}
