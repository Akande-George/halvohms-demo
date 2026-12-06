"use client";

import { WardBoard } from "@/components/organisms/wards/ward-board";
import { RequirePermission } from "@/components/templates/require-permission";

/** Wards: the bed map, admissions and each admitted patient. */
export default function WardsPage() {
  return (
    <RequirePermission resource="inpatient">
      <WardBoard />
    </RequirePermission>
  );
}
