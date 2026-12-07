"use client";

import { SuppliesCard } from "@/components/organisms/clinical/supplies-card";
import { SummaryList, useConfirm } from "@/components/molecules/confirm-provider";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, BedDouble, CircleCheck, FileX2, Send } from "lucide-react";
import { finishEncounter, formatAge, getConsultation, startConsultation } from "@/lib/data";
import { useData, useSession } from "@/lib/hooks/use-data";
import { can } from "@/lib/permissions";
import { formatDateTime } from "@/lib/utils/time";
import { CodeChip } from "@/components/atoms/code-chip";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { PatientIdentity } from "@/components/molecules/patient-identity";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ENCOUNTER_CLASS, ENCOUNTER_STATUS } from "../patients/chart/status-labels";
import { ReferralDialog, type ReferralSubject } from "../queue/referral-dialog";
import { AdmitDialog, type AdmitTarget } from "../wards/admit-dialog";
import { ContextPanel } from "./context-panel";
import { DiagnosisCard } from "./diagnosis-card";
import { OrdersCard } from "./orders-card";
import { PrescriptionCard } from "./prescription-card";
import { SoapCard } from "./soap-card";

/**
 * The doctor's consultation screen for one visit: note, diagnoses, tests,
 * prescription, and the patient's background on the right. Every action
 * here takes effect in other modules straight away (lab and imaging work
 * lists, pharmacy queue, the invoice).
 */
export function ConsultationView({ encounterId }: { encounterId: string }) {
  const router = useRouter();
  const { data: c, error } = useData(() => getConsultation(encounterId), [encounterId]);
  const { user } = useSession();
  const [refer, setRefer] = useState<ReferralSubject | null>(null);
  const [admit, setAdmit] = useState<AdmitTarget | null>(null);
  const [actionError, setActionError] = useState<string>();
  const confirm = useConfirm();

  // An admitted patient's ward round goes back to their ward page; a clinic visit goes back to the queue
  const stay = c?.encounter.hospitalisation;
  const backHref = stay ? `/wards/${encounterId}` : "/queue";
  const back = (
    <Link href={backHref} className="mb-4 inline-flex items-center gap-1.5 rounded-md text-sm font-medium text-muted-foreground hover:text-foreground">
      <ArrowLeft aria-hidden className="size-4" /> {stay ? "Ward" : "Queue"}
    </Link>
  );

  if (error) {
    return (
      <>
        {back}
        {error.name === "NotFoundError" ? (
          <Card className="shadow-soft ring-border">
            <EmptyState icon={FileX2} title="Visit not found" />
          </Card>
        ) : (
          <ErrorState error={error} />
        )}
      </>
    );
  }
  if (!c) return <ConsultationSkeleton />;

  const { encounter, patient } = c;
  const run = (action: () => unknown) => {
    try {
      action();
      setActionError(undefined);
      return true;
    } catch (e) {
      setActionError((e as Error).message);
      return false;
    }
  };

  return (
    <>
      {back}

      {/* Who and which visit */}
      <Card className="shadow-soft mb-5 gap-4 p-5 ring-border">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <Link href={`/patients/${patient.id}`} className="rounded-lg hover:opacity-90" aria-label={`Open ${c.name}'s chart`}>
            <PatientIdentity given={patient.name.given} family={patient.name.family} name={c.name} age={c.age} ageLabel={formatAge(patient.birthDate)} gender={patient.gender} mpiId={patient.mpiId} size="lg" />
          </Link>
          <div className="flex flex-wrap gap-2">
            <StatusBadge tone={ENCOUNTER_CLASS[encounter.class].tone}>{ENCOUNTER_CLASS[encounter.class].label}</StatusBadge>
            <StatusBadge tone={ENCOUNTER_STATUS[encounter.encounterStatus].tone}>{ENCOUNTER_STATUS[encounter.encounterStatus].label}</StatusBadge>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
          {c.mrn && (
            <span className="flex items-center gap-1.5">
              MRN <CodeChip>{c.mrn}</CodeChip>
            </span>
          )}
          <span>
            <span className="font-medium text-foreground">{encounter.reason}</span>
          </span>
          <span>
            {c.doctorName} · {c.departmentName}
          </span>
          <span>Arrived {formatDateTime(encounter.periodStart)}</span>
          {c.payerName && <span>Insurance: {c.payerName}</span>}
        </div>
      </Card>

      {c.notStarted && c.canWrite && (
        <Alert className="mb-5 border-info/25 bg-info-tint text-info-foreground">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3 text-info-foreground">
            The patient is still in the waiting area.
            <Button size="sm" onClick={() => run(() => startConsultation(encounter.id))}>
              Call in and start
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <SoapCard key={encounter.id} consultation={c} />
          <DiagnosisCard consultation={c} />
          <OrdersCard consultation={c} />
          <PrescriptionCard consultation={c} />
        </div>
        <aside className="space-y-5 lg:sticky lg:top-4 lg:self-start">
          <ContextPanel consultation={c} />
          <SuppliesCard encounterId={encounter.id} facilityId={encounter.facilityId} open={encounter.encounterStatus !== "finished" && encounter.encounterStatus !== "cancelled"} />
        </aside>
      </div>

      {/* Admitted: discharge happens on the ward page */}
      {c.canWrite && stay && (
        <Card className="shadow-soft mt-5 flex-row flex-wrap items-center justify-between gap-3 p-4 ring-border">
          <p className="text-sm text-muted-foreground">Ward round note. New prescriptions appear on the ward page, ready for the drug chart.</p>
          <Button asChild>
            <Link href={`/wards/${encounter.id}`}>
              <BedDouble aria-hidden /> Back to ward
            </Link>
          </Button>
        </Card>
      )}

      {/* Closing the visit */}
      {c.canWrite && !stay && (
        <Card className="shadow-soft mt-5 flex-row flex-wrap items-center justify-between gap-3 p-4 ring-border">
          <p className="text-sm text-muted-foreground">
            {c.diagnoses.length === 0 ? "Add at least one diagnosis before you finish, so the visit can be billed and claimed." : "Finishing closes the note. Orders and prescriptions carry on in the lab and pharmacy."}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() => setRefer({ encounterId: encounter.id, facilityId: encounter.facilityId, patientName: c.name, patientAge: c.age, complaint: encounter.reason })}
            >
              <Send aria-hidden /> Refer
            </Button>
            {user && can(user.role, "inpatient", "create") && (
              <Button variant="outline" onClick={() => setAdmit({ kind: "visit", encounterId: encounter.id, patient, facilityId: encounter.facilityId, reason: c.diagnoses[0]?.code.display ?? encounter.reason })}>
                <BedDouble aria-hidden /> Admit
              </Button>
            )}
            <Button
              disabled={c.diagnoses.length === 0}
              onClick={async () => {
                // Finishing locks the note for good, so show what is being closed
                const ok = await confirm({
                  title: "Finish this visit?",
                  description: "The note is locked and becomes part of the permanent record. Save any changes to the note first: unsaved typing is lost.",
                  confirmLabel: "Finish visit",
                  kind: "permanent",
                  details: (
                    <SummaryList
                      rows={[
                        ["Note", encounter.soap ? "Saved" : "No note saved"],
                        ["Diagnoses", c.diagnoses.map((d) => `${d.code.code} ${d.code.display}`).join("\n")],
                        ["Tests ordered", String(c.orders.length)],
                        ["Medicines", String(c.prescriptions.length)],
                      ]}
                    />
                  ),
                });
                if (ok && run(() => finishEncounter(encounter.id))) router.push("/queue");
              }}
            >
              <CircleCheck aria-hidden /> Finish visit
            </Button>
          </div>
          {actionError && <p className="w-full text-sm text-destructive-foreground">{actionError}</p>}
        </Card>
      )}

      <ReferralDialog subject={refer} onClose={() => setRefer(null)} />
      <AdmitDialog target={admit} onClose={() => setAdmit(null)} onAdmitted={(id) => router.push(`/wards/${id}`)} />
    </>
  );
}

export function ConsultationSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading consultation">
      <div className="h-6 w-24 animate-pulse rounded bg-muted" />
      <div className="h-32 animate-pulse rounded-xl bg-muted" />
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="h-96 animate-pulse rounded-xl bg-muted lg:col-span-2" />
        <div className="h-96 animate-pulse rounded-xl bg-muted" />
      </div>
    </div>
  );
}
