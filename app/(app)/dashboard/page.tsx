"use client";

import { Dashboard } from "@/components/dashboard/dashboard";
import { RequirePermission } from "@/components/shell/require-permission";

export default function DashboardPage() {
  return (
    <RequirePermission resource="dashboard">
      <Dashboard />
    </RequirePermission>
  );
}
