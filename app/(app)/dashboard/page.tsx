"use client";

import { Dashboard } from "@/components/organisms/dashboard/dashboard";
import { RequirePermission } from "@/components/templates/require-permission";

export default function DashboardPage() {
  return (
    <RequirePermission resource="dashboard">
      <Dashboard />
    </RequirePermission>
  );
}
