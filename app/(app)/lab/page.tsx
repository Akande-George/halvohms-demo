"use client";

import { LabBoard } from "@/components/organisms/lab/lab-board";
import { RequirePermission } from "@/components/templates/require-permission";

/** Lab work list: collect sample → enter result → sign off. */
export default function LabPage() {
  return (
    <RequirePermission resource="lab-orders">
      <LabBoard />
    </RequirePermission>
  );
}
