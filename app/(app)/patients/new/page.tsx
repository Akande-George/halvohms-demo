"use client";

import { RegistrationForm } from "@/components/organisms/patients/registration-form";
import { RequirePermission } from "@/components/templates/require-permission";

export default function NewPatientPage() {
  return (
    <RequirePermission resource="patients" action="create">
      <RegistrationForm />
    </RequirePermission>
  );
}
