"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, EyeOff, UserX } from "lucide-react";
import { canUploadDocuments, getPatientChart } from "@/lib/data";
import { useData, useSession } from "@/lib/hooks/use-data";
import { ageInYears } from "@/lib/utils/time";
import { ImmunisationCard } from "@/components/organisms/immunisations/immunisation-card";
import { can, canBreakGlass } from "@/lib/permissions";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BillingTab } from "./tab-billing";
import { BreakGlassPanel } from "./break-glass-panel";
import { DocumentsTab } from "./tab-documents";
import { TimelineTab } from "./tab-timeline";
import { MedicationsTab } from "./tab-medications";
import { PatientBanner } from "./patient-banner";
import { DeathPanel } from "../../deaths/death-panel";
import { PregnancyTab } from "./tab-pregnancy";
import { PrivacyTab } from "./tab-privacy";
import { ResultsTab } from "./tab-results";
import { SummaryTab } from "./tab-summary";
import { VisitsTab } from "./tab-visits";

/**
 * One patient's chart: banner, then tabs. Each tab only appears if the role
 * may see that part of the record (minimum access). Opening the chart is
 * written to the audit log by the data layer.
 */
export function PatientChartView({ patientId }: { patientId: string }) {
  const { user } = useSession();
  const { data: chart, error } = useData(() => getPatientChart(patientId), [patientId]);
  // Links can open a tab directly, e.g. /patients/pat-0001?tab=immunisations
  const wantedTab = useSearchParams().get("tab");
  if (!user) return null;

  const back = (
    <Link href="/patients" className="mb-4 inline-flex items-center gap-1.5 rounded-md text-sm font-medium text-muted-foreground hover:text-foreground">
      <ArrowLeft aria-hidden className="size-4" /> Patients
    </Link>
  );

  if (error) {
    if (error.name === "PatientAccessError") return <BreakGlassPanel patientId={patientId} allowed={canBreakGlass(user.role)} />;
    if (error.name === "NotFoundError") {
      return (
        <>
          {back}
          <Card className="shadow-soft ring-border">
            <EmptyState icon={UserX} title="Patient not found">
              The record may have been merged into another one.
            </EmptyState>
          </Card>
        </>
      );
    }
    return (
      <>
        {back}
        <ErrorState error={error} />
      </>
    );
  }
  if (!chart) return null;

  const admission = chart.encounters.find((e) => e.class === "IMP" && e.encounterStatus === "in-progress")?.hospitalisation;
  const mrns = chart.patient.mrns.map((m) => ({ code: chart.names[m.facilityId] ?? m.facilityId, mrn: m.mrn }));

  // Tabs this role may open
  const tabs = [
    { id: "summary", label: "Summary", show: true },
    { id: "timeline", label: "Timeline", show: !chart.limitedView && can(user, "encounters") },
    { id: "visits", label: `Visits (${chart.encounters.length})`, show: !chart.limitedView && can(user, "encounters") },
    { id: "results", label: "Results", show: !chart.limitedView && (can(user, "lab-results") || can(user, "imaging")) },
    { id: "medications", label: "Medications", show: !chart.limitedView && can(user, "prescriptions") },
    { id: "immunisations", label: "Immunisations", show: !chart.limitedView && can(user, "immunisations") },
    { id: "pregnancy", label: "Pregnancies", show: !chart.limitedView && can(user, "maternity") && chart.patient.gender === "female" && ageInYears(chart.patient.birthDate) >= 10 },
    { id: "billing", label: chart.limitedView ? "Claims" : "Billing", show: chart.limitedView || can(user, "billing") || can(user, "claims") },
    { id: "documents", label: "Documents", show: !chart.limitedView && (can(user, "encounters") || can(user, "patients", "update")) },
    { id: "privacy", label: "Privacy and consent", show: !chart.limitedView && can(user, "consent") },
  ].filter((t) => t.show);

  return (
    <>
      {back}
      <PatientBanner patient={chart.patient} coverages={chart.coverages} mrns={mrns} admittedTo={admission ? chart.names[admission.wardId] : undefined} emergencyAccess={chart.emergencyAccess} />
      <DeathPanel patient={chart.patient} encounterId={chart.encounters.find((e) => e.class === "IMP" && e.encounterStatus === "in-progress")?.id ?? chart.encounters.find((e) => !["finished", "cancelled"].includes(e.encounterStatus))?.id} limitedView={chart.limitedView} />

      {chart.hiddenRecordCount > 0 && (
        <Alert className="mt-4 border-info/25 bg-info-tint text-info-foreground">
          <EyeOff aria-hidden />
          <AlertDescription className="text-info-foreground">
            {chart.hiddenRecordCount} records from other facilities are hidden: the patient has not agreed to share records between facilities.
          </AlertDescription>
        </Alert>
      )}

      <Tabs defaultValue={tabs.some((t) => t.id === wantedTab) ? wantedTab! : "summary"} className="mt-5 gap-4">
        {/* Scrolls sideways on narrow screens; padding leaves room for the focus ring */}
        <div className="scroll-quiet -m-1 overflow-x-auto overflow-y-hidden p-1">
          <TabsList className="h-11 rounded-xl bg-card p-1 shadow-soft ring-1 ring-border">
            {tabs.map((t) => (
              <TabsTrigger key={t.id} value={t.id} className="h-9 rounded-lg px-3.5 data-[state=active]:bg-accent data-[state=active]:text-accent-foreground data-[state=active]:shadow-none">
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        <TabsContent value="summary">
          <SummaryTab chart={chart} />
        </TabsContent>
        <TabsContent value="timeline">
          <TimelineTab chart={chart} canOpenVisits={can(user, "encounters")} />
        </TabsContent>
        <TabsContent value="visits">
          <VisitsTab chart={chart} />
        </TabsContent>
        <TabsContent value="results">
          <ResultsTab chart={chart} />
        </TabsContent>
        <TabsContent value="medications">
          <MedicationsTab chart={chart} />
        </TabsContent>
        <TabsContent value="immunisations">{tabs.some((t) => t.id === "immunisations") && <ImmunisationCard patientId={chart.patient.id} patientName={`${chart.patient.name.given} ${chart.patient.name.family}`} canRecord={can(user, "immunisations", "create")} />}</TabsContent>
        <TabsContent value="pregnancy">{tabs.some((t) => t.id === "pregnancy") && <PregnancyTab chart={chart} canBook={can(user, "maternity", "create")} />}</TabsContent>
        <TabsContent value="billing">
          <BillingTab chart={chart} canOpenClaims={can(user, "claims")} />
        </TabsContent>
        <TabsContent value="documents">
          <DocumentsTab chart={chart} canUpload={canUploadDocuments(user)} canWrite={can(user, "clinical-notes", "create")} />
        </TabsContent>
        <TabsContent value="privacy">{tabs.some((t) => t.id === "privacy") && <PrivacyTab chart={chart} />}</TabsContent>
      </Tabs>
    </>
  );
}

export function ChartSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading patient">
      <div className="h-6 w-24 animate-pulse rounded bg-muted" />
      <div className="h-44 animate-pulse rounded-xl bg-muted" />
      <div className="h-11 w-96 max-w-full animate-pulse rounded-xl bg-muted" />
      <div className="h-72 animate-pulse rounded-xl bg-muted" />
    </div>
  );
}
