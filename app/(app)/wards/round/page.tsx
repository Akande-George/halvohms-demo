"use client";

import { RoundPicker } from "@/components/organisms/ward-round/round-picker";
import { RequirePermission } from "@/components/templates/require-permission";

/** Ward rounds: choose a ward to start or continue today's round. */
export default function WardRoundsPage() {
  return (
    <RequirePermission resource="inpatient">
      <RoundPicker />
    </RequirePermission>
  );
}
