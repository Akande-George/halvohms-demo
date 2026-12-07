"use client";

import { RoundPicker } from "@/components/organisms/ward-round/round-picker";
import { RequirePermission } from "@/components/templates/require-permission";

/** Ward rounds: choose a ward to start or continue today's round. */
export default function WardRoundsPage() {
  return (
    // The ward round needs both inpatient access and clinical notes
    <RequirePermission resource="inpatient">
      <RequirePermission resource="clinical-notes">
        <RoundPicker />
      </RequirePermission>
    </RequirePermission>
  );
}
