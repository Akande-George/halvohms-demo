import { Suspense } from "react";
import { CafeteriaDesk } from "@/components/organisms/cafeteria/cafeteria-desk";
import { RequirePermission } from "@/components/templates/require-permission";

/** The cafeteria. The tab comes from the address (?tab=till), so it is read inside <Suspense>. */
export default function CafeteriaPage() {
  return (
    <Suspense>
      <RequirePermission resource="cafeteria">
        <CafeteriaDesk />
      </RequirePermission>
    </Suspense>
  );
}
