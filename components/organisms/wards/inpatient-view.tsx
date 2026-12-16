"use client";

import { SuppliesCard } from "@/components/organisms/clinical/supplies-card";
import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, ArrowRightLeft, ClipboardPen, FileX2, HeartPulse, LogOut, Stethoscope, TriangleAlert } from "lucide-react";
import { getInpatientView, unitLabel, type InpatientView as View } from "@/lib/data";
import { VITAL_SHORT_NAMES } from "@/lib/codes/loinc";
import { useData } from "@/lib/hooks/use-data";
import { cn } from "@/lib/utils/cn";
import { richTextToPlain } from "@/lib/utils/rich-text";
import { formatDateTime, formatTime } from "@/lib/utils/time";
import { CodeChip } from "@/components/atoms/code-chip";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { PanelCard } from "@/components/molecules/panel-card";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { RichText } from "@/components/ui/rich-text";
import { Skeleton } from "@/components/ui/skeleton";
import { VitalsDialog } from "../clinical/vitals-dialog";
import { DischargeDialog } from "./discharge-dialog";
import { DrugChartCard } from "./drug-chart-card";
import { MoveBedDialog } from "./move-bed-dialog";
import { NursingNotesCard } from "./nursing-notes-card";

const DISPOSITION: Record<string, string> = { home: "home", referred: "to another facility", "against-advice": "against medical advice", died: "deceased" };

/** One admitted patient: who and where, drug chart, nursing notes, vital signs, and the doctor's actions. */
export function InpatientView({ encounterId }: { encounterId: string }) {
  const { data: v, error } = useData(() => getInpatientView(encounterId), [encounterId]);
  const [dialog, setDialog] = useState<"vitals" | "move" | "discharge" | null>(null);
  const [actionError, setActionError] = useState<Error | null>(null);

  const back = (
    <Link href="/wards" className="mb-4 inline-flex items-center gap-1.5 rounded-md text-sm font-medium text-muted-foreground hover:text-foreground">
      <ArrowLeft aria-hidden className="size-4" /> Wards
    </Link>
  );
  if (error) {
    return (
      <>
        {back}
        {error.name === "NotFoundError" ? (
          <Card className="shadow-soft ring-border">
            <EmptyState icon={FileX2} title="Admission not found" />
          </Card>
        ) : (
          <ErrorState error={error} />
        )}
      </>
    );
  }
  if (!v) return <InpatientSkeleton />;
  const stay = v.encounter.hospitalisation!;

  return (
    <>
      {back}
      <Card className="shadow-soft mb-5 gap-3 p-5 ring-border">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <Link href={`/patients/${v.patient.id}`} className="text-xl font-semibold tracking-tight hover:text-primary">
              {v.patient.name}
            </Link>
            <p className="text-sm text-muted-foreground">
              {v.patient.age} years · {v.patient.gender}
              {v.patient.mrn && (
                <>
                  {" "}
                  · MRN <CodeChip>{v.patient.mrn}</CodeChip>
                </>
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {v.discharged ? (
              <StatusBadge tone="neutral">Discharged {DISPOSITION[stay.dischargeDisposition ?? "home"]}</StatusBadge>
            ) : (
              <StatusBadge tone="brand">
                {v.ward?.name}, bed {v.bed?.label} · day {v.day}
              </StatusBadge>
            )}
          </div>
        </div>
        <p className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
          {/* One line in the header, so the reason is shown as plain text */}
          <span className="font-medium text-foreground">{richTextToPlain(stay.admissionReason)}</span>
          <span>Admitted {formatDateTime(stay.admittedAt)} by {v.admittedBy}</span>
          <span>Doctor: {v.attending}</span>
          {stay.dischargedAt && <span>Discharged {formatDateTime(stay.dischargedAt)}</span>}
        </p>
        {v.allergies.length > 0 && (
          <p className="flex flex-wrap items-center gap-2 rounded-lg border border-destructive/30 bg-destructive-tint px-3 py-2 text-sm text-destructive-foreground">
            <TriangleAlert aria-hidden className="size-4" />
            <span className="font-semibold">Allergies:</span> {v.allergies.map((a) => `${a.substance} (${a.reaction})`).join("; ")}
          </p>
        )}
        {(v.can.vitals || v.can.wardRound || v.can.move || v.can.discharge || (v.ward && v.can.roundView)) && (
          <div className="flex flex-wrap gap-2 border-t pt-3">
            {v.can.vitals && (
              <Button variant="outline" size="sm" onClick={() => setDialog("vitals")}>
                <HeartPulse aria-hidden /> Take vital signs
              </Button>
            )}
            {v.ward && v.can.roundView && (
              <Button variant="outline" size="sm" asChild>
                <Link href={`/wards/round/${v.ward.id}`}>
                  <ClipboardPen aria-hidden /> Ward round view
                </Link>
              </Button>
            )}
            {v.can.wardRound && (
              <Button variant="outline" size="sm" asChild>
                <Link href={`/consultation/${v.encounter.id}`}>
                  <Stethoscope aria-hidden /> Ward round (notes, orders, prescribe)
                </Link>
              </Button>
            )}
            {v.can.move && (
              <Button variant="outline" size="sm" onClick={() => setDialog("move")}>
                <ArrowRightLeft aria-hidden /> Move bed
              </Button>
            )}
            {v.can.discharge && (
              <Button size="sm" className="ml-auto" onClick={() => setDialog("discharge")}>
                <LogOut aria-hidden /> Discharge
              </Button>
            )}
          </div>
        )}
        {actionError && <p role="alert" className="text-sm font-medium text-destructive-foreground">{actionError.message}</p>}
      </Card>

      {v.discharged && stay.dischargeSummary && (
        <PanelCard title="Discharge summary" description={`Saved to the patient's documents`} className="mb-5">
          <RichText value={stay.dischargeSummary} className="border-t px-5 py-4 text-sm" />
        </PanelCard>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <DrugChartCard view={v} onError={setActionError} />
          <NursingNotesCard view={v} />
        </div>
        <aside className="space-y-5 lg:sticky lg:top-4 lg:self-start">
          <VitalsPanel view={v} />
          <SuppliesCard encounterId={v.encounter.id} facilityId={v.encounter.facilityId} open={v.encounter.encounterStatus !== "finished" && v.encounter.encounterStatus !== "cancelled"} />
          <PanelCard title="Diagnoses this stay">
            {v.diagnoses.length === 0 ? (
              <p className="px-5 pb-4 text-sm text-muted-foreground">None recorded yet</p>
            ) : (
              <ul className="divide-y border-t text-sm">
                {v.diagnoses.map((d) => (
                  <li key={d.id} className="flex items-center gap-2 px-5 py-2">
                    <CodeChip>{d.code.code}</CodeChip> {d.code.display}
                  </li>
                ))}
              </ul>
            )}
          </PanelCard>
        </aside>
      </div>

      <VitalsDialog subject={dialog === "vitals" ? { encounterId: v.encounter.id, description: `${v.patient.name}, ${v.ward?.name} bed ${v.bed?.label}.` } : null} onClose={() => setDialog(null)} />
      {v.bed && (
        <MoveBedDialog open={dialog === "move"} encounterId={v.encounter.id} facilityId={v.encounter.facilityId} patient={v.patientRecord} onClose={() => setDialog(null)} />
      )}
      <DischargeDialog view={v} open={dialog === "discharge"} onClose={() => setDialog(null)} />
    </>
  );
}

function VitalsPanel({ view }: { view: View }) {
  const newest = view.vitals.reduce<string | undefined>((t, o) => (!t || o.effectiveAt > t ? o.effectiveAt : t), undefined);
  return (
    <PanelCard title="Latest vital signs" description={newest ? `Last taken ${formatDateTime(newest)}` : "Not taken this stay"}>
      {view.vitals.length > 0 && (
        <dl className="divide-y border-t text-sm">
          {view.vitals.map((o) => {
            const abnormal = o.interpretation && o.interpretation !== "N";
            return (
              <div key={o.id} className="flex justify-between gap-3 px-5 py-2">
                <dt className="text-muted-foreground">{VITAL_SHORT_NAMES[o.code.code] ?? o.code.display}</dt>
                <dd className={cn("font-medium tabular-nums", abnormal && "text-warning-foreground", (o.interpretation === "HH" || o.interpretation === "LL") && "text-destructive-foreground")}>
                  {o.valueQuantity?.value} {unitLabel(o.valueQuantity?.unit ?? "")}
                  <span className="ml-1.5 text-xs font-normal text-muted-foreground">{formatTime(o.effectiveAt)}</span>
                </dd>
              </div>
            );
          })}
        </dl>
      )}
    </PanelCard>
  );
}

export function InpatientSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading admission">
      <Skeleton className="h-40 rounded-2xl" />
      <div className="grid gap-5 lg:grid-cols-3">
        <Skeleton className="h-80 rounded-2xl lg:col-span-2" />
        <Skeleton className="h-80 rounded-2xl" />
      </div>
    </div>
  );
}
