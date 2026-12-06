"use client";

import { PharmacyBoard } from "@/components/organisms/pharmacy/pharmacy-board";
import { RequirePermission } from "@/components/templates/require-permission";

/** Pharmacy: prescription queue, dispensing, and drug stock by batch and expiry. */
export default function PharmacyPage() {
  return (
    <RequirePermission resource="dispensing">
      <PharmacyBoard />
    </RequirePermission>
  );
}
