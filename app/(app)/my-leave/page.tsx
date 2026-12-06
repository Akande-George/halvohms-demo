"use client";

import { MyLeave } from "@/components/organisms/hr/my-leave";
import { RequirePermission } from "@/components/templates/require-permission";

/** Every staff member's own leave and attendance page. */
export default function MyLeavePage() {
  return (
    <RequirePermission resource="leave">
      <MyLeave />
    </RequirePermission>
  );
}
