"use client";

import { AmbulanceDesk } from "@/components/organisms/ambulance/ambulance-desk";
import { RequirePermission } from "@/components/templates/require-permission";

/** Ambulance dispatch and crew trips. */
export default function AmbulancePage() {
  return (
    <RequirePermission resource="ambulance">
      <AmbulanceDesk />
    </RequirePermission>
  );
}
