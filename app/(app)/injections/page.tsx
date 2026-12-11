"use client";

import { InjectionClinic } from "@/components/organisms/injections/injection-clinic";
import { RequirePermission } from "@/components/templates/require-permission";

/** The injection clinic: booked injections for today and overdue ones. */
export default function InjectionsPage() {
  return (
    <RequirePermission resource="medication-administration">
      <InjectionClinic />
    </RequirePermission>
  );
}
