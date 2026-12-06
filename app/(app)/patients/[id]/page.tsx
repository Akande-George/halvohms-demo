import { Suspense } from "react";
import { PatientChartView, ChartSkeleton } from "@/components/organisms/patients/chart/patient-chart";
import { RequirePermission } from "@/components/templates/require-permission";

/**
 * A patient's chart. The id in the address is only known when someone opens
 * it, so it is read inside <Suspense> (required by Next.js 16 Cache Components).
 */
export default function PatientChartPage({ params }: PageProps<"/patients/[id]">) {
  return (
    <Suspense fallback={<ChartSkeleton />}>
      {params.then(({ id }) => (
        <RequirePermission resource="patients">
          <PatientChartView patientId={id} />
        </RequirePermission>
      ))}
    </Suspense>
  );
}
