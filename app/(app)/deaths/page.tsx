"use client";

import { Suspense } from "react";
import { DeathsDesk } from "@/components/organisms/deaths/deaths-desk";
import { RequirePermission } from "@/components/templates/require-permission";

/** Deaths and the mortuary. The desk reads ?tab= from the address, so it sits inside <Suspense> (Next.js 16 needs this). */
export default function DeathsPage() {
  return (
    <RequirePermission resource="death-records">
      <Suspense>
        <DeathsDesk />
      </Suspense>
    </RequirePermission>
  );
}
