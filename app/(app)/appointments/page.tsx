"use client";

import { AppointmentBook } from "@/components/organisms/appointments/appointment-book";
import { RequirePermission } from "@/components/templates/require-permission";

/** The appointment book and the referral inbox. */
export default function AppointmentsPage() {
  return (
    <RequirePermission resource="appointments">
      <AppointmentBook />
    </RequirePermission>
  );
}
