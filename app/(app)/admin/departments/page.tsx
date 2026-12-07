"use client";

import { DepartmentsDesk } from "@/components/organisms/admin/departments-desk";
import { RequirePermission } from "@/components/templates/require-permission";

/** Departments at each facility and who heads them. */
export default function DepartmentsPage() {
  return (
    <RequirePermission resource="hr">
      <DepartmentsDesk />
    </RequirePermission>
  );
}
