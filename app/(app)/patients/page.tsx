"use client";

import { PatientList } from "@/components/organisms/patients/patient-list";
import { RequirePermission } from "@/components/templates/require-permission";

export default function PatientsPage() {
  return (
    <RequirePermission resource="patients">
      <PatientList />
    </RequirePermission>
  );
}
