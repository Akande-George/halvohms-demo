"use client";

import { CosignList } from "@/components/organisms/cosign-list";
import { RequirePermission } from "@/components/templates/require-permission";

/** Attendings: residents' discharge summaries and operations waiting for co-signature. */
export default function CosignPage() {
  return (
    <RequirePermission resource="cosign">
      <CosignList />
    </RequirePermission>
  );
}
