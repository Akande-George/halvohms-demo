"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Baby, ClipboardPlus, HeartPulse, SearchX } from "lucide-react";
import { endPregnancy, getPregnancy, type PregnancyDetail } from "@/lib/data";
import { useData, useSession } from "@/lib/hooks/use-data";
import { can } from "@/lib/permissions";
import { richTextToPlain } from "@/lib/utils/rich-text"; // visit notes join into one table cell as plain text
import { formatDate } from "@/lib/utils/time";
import { RiskBadge } from "@/components/atoms/risk-badge";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { InfoList } from "@/components/molecules/info-list";
import { PanelCard } from "@/components/molecules/panel-card";
import { ReasonDialog } from "@/components/organisms/reason-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AntenatalVisitDialog } from "./antenatal-visit-dialog";
import { DeliveryDialog } from "./delivery-dialog";
import { LabourPanel } from "./labour-panel";
import { PartographDialog, type PartographMode } from "./partograph-dialog";

const STATUS = {
  active: { label: "In antenatal care", tone: "brand" },
  "in-labour": { label: "In labour", tone: "warn" },
  delivered: { label: "Delivered", tone: "ok" },
  ended: { label: "Closed", tone: "neutral" },
} as const;

const PRESENTATION = { cephalic: "Cephalic", breech: "Breech", transverse: "Transverse", "not-sure": "Not sure" } as const;

/** One pregnancy: who, how far along, the risk score and why, antenatal visits, and labour and birth. */
export function PregnancyView({ pregnancyId }: { pregnancyId: string }) {
  const { user } = useSession();
  const { data: detail, error } = useData(() => getPregnancy(pregnancyId), [pregnancyId]);
  const [visiting, setVisiting] = useState(false);
  const [partograph, setPartograph] = useState<PartographMode | null>(null);
  const [delivering, setDelivering] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  if (!user) return null;

  const back = (
    <Link href="/maternity" className="mb-4 inline-flex items-center gap-1.5 rounded-md text-sm font-medium text-muted-foreground hover:text-foreground">
      <ArrowLeft aria-hidden className="size-4" /> Maternity
    </Link>
  );
  if (error) {
    return (
      <>
        {back}
        {error.name === "NotFoundError" ? (
          <Card className="shadow-soft ring-border">
            <EmptyState icon={SearchX} title="Pregnancy not found" />
          </Card>
        ) : (
          <ErrorState error={error} />
        )}
      </>
    );
  }
  if (!detail) return <PregnancySkeleton />;

  const { summary } = detail;
  const p = summary.pregnancy;
  const canCreate = can(user, "maternity", "create");
  const canUpdate = can(user, "maternity", "update");
  // Antenatal visits and partograph checks record vital signs: doctors and nurses only
  const takesVitals = can(user, "vitals", "create");

  return (
    <>
      {back}
      <Card className="shadow-soft gap-4 p-5 ring-border">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="min-w-0 space-y-1">
            <h1 className="text-xl font-semibold tracking-tight md:text-2xl">
              <Link href={`/patients/${p.patientId}`} className="hover:text-primary">
                {summary.name}
              </Link>
            </h1>
            <p className="text-sm text-muted-foreground">
              {summary.age} years · {summary.obstetricCode} · {summary.facilityName}
              {summary.mrn && (
                <>
                  {" "}
                  · <span className="font-mono text-xs">{summary.mrn}</span>
                </>
              )}
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <StatusBadge tone={STATUS[p.episodeStatus].tone}>{STATUS[p.episodeStatus].label}</StatusBadge>
              <RiskBadge level={summary.risk.level} score={summary.risk.score} />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {p.episodeStatus === "active" && canCreate && takesVitals && (
              <>
                <Button onClick={() => setVisiting(true)}>
                  <ClipboardPlus aria-hidden /> Record visit
                </Button>
                <Button variant="outline" onClick={() => setPartograph({ kind: "start", pregnancyId: p.id })}>
                  <HeartPulse aria-hidden /> Start labour
                </Button>
              </>
            )}
            {p.episodeStatus === "in-labour" && detail.labour && canUpdate && (
              <>
                {takesVitals && (
                  <Button onClick={() => setPartograph({ kind: "check", labourId: detail.labour!.id })}>
                    <HeartPulse aria-hidden /> Add partograph check
                  </Button>
                )}
                <Button variant="outline" onClick={() => setDelivering(detail.labour!.id)}>
                  <Baby aria-hidden /> Record birth
                </Button>
              </>
            )}
            {p.episodeStatus === "active" && canUpdate && (
              <Button variant="ghost" className="text-muted-foreground" onClick={() => setClosing(true)}>
                Close record
              </Button>
            )}
          </div>
        </div>
        <InfoList
          className="sm:grid-cols-3 lg:grid-cols-6"
          items={[
            { label: p.episodeStatus === "delivered" ? "Gestation at birth" : "Gestation today", value: summary.gestation },
            { label: "Expected delivery", value: formatDate(p.edd) },
            { label: "Last period (LMP)", value: formatDate(p.lmp) },
            { label: "Booked", value: formatDate(p.bookedAt) },
            // Only women still in antenatal care have a next visit
            ...(p.episodeStatus === "active" ? [{ label: "Next visit", value: summary.nextVisitDate ? `${formatDate(summary.nextVisitDate)}${summary.missedVisit ? " (missed)" : ""}` : undefined }] : []),
            { label: "Height", value: p.history.heightCm ? `${p.history.heightCm} cm` : undefined },
          ]}
        />
        {p.endReason && <p className="text-sm text-muted-foreground">Closed: {richTextToPlain(p.endReason)}</p>}
      </Card>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_22rem]">
        <div className="min-w-0 space-y-5">
          {detail.labour && <LabourPanel detail={detail} />}
          <VisitsCard detail={detail} />
        </div>
        <PanelCard title="Risk score" description="Points for each risk factor. 4 or more is high risk.">
          <div className="space-y-3 px-5 pb-5">
            {summary.risk.factors.length === 0 ? (
              <p className="text-sm text-muted-foreground">No risk factors found.</p>
            ) : (
              <ul className="space-y-2">
                {summary.risk.factors.map((f) => (
                  <li key={f.label} className="flex items-start justify-between gap-3 text-sm">
                    <span>{f.label}</span>
                    <span className="shrink-0 font-medium tabular-nums">+{f.points}</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="border-t pt-3 text-sm">{summary.risk.advice}</p>
            {summary.risk.level === "high" && summary.atPrimaryCare && p.episodeStatus === "active" && (
              <p className="text-sm font-medium text-destructive-foreground">She is booked at a primary care clinic. Refer her to the hospital for delivery from the Queue page.</p>
            )}
            <p className="text-xs text-muted-foreground">This score supports clinical judgement. It does not replace it.</p>
          </div>
        </PanelCard>
      </div>

      <AntenatalVisitDialog open={visiting} onClose={() => setVisiting(false)} pregnancyId={p.id} gestation={summary.gestation} name={summary.name} />
      <PartographDialog mode={partograph} onClose={() => setPartograph(null)} name={summary.name} />
      <DeliveryDialog labourId={delivering} onClose={() => setDelivering(null)} name={summary.name} />
      <ReasonDialog
        open={closing}
        title="Close this pregnancy record?"
        description="Use this if the pregnancy ended without a birth here, for example a miscarriage or a move to another hospital. The record is kept."
        confirmLabel="Close record"
        placeholder="Miscarriage at 11 weeks, moved to Abuja…"
        onConfirm={(reason) => {
          endPregnancy(p.id, reason);
          setClosing(false);
        }}
        onClose={() => setClosing(false)}
      />
    </>
  );
}

function VisitsCard({ detail }: { detail: PregnancyDetail }) {
  return (
    <PanelCard title="Antenatal visits" description={`${detail.visits.length} so far. WHO advises at least eight contacts.`}>
      {detail.visits.length === 0 ? (
        <EmptyState icon={ClipboardPlus} title="No visits yet">
          Record her first antenatal visit.
        </EmptyState>
      ) : (
        <div className="overflow-x-auto px-2 pb-3">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Weeks</TableHead>
                <TableHead>BP</TableHead>
                <TableHead>Weight</TableHead>
                <TableHead>Fundus</TableHead>
                <TableHead>Fetal heart</TableHead>
                <TableHead>Lie</TableHead>
                <TableHead>Protein</TableHead>
                <TableHead>Hb</TableHead>
                <TableHead>Note</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {detail.visits.map((v) => {
                const highBp = v.systolic >= 140 || v.diastolic >= 90;
                const lowHb = v.haemoglobin !== undefined && v.haemoglobin < 11;
                return (
                  <TableRow key={v.id}>
                    <TableCell className="whitespace-nowrap">{formatDate(v.visitAt)}</TableCell>
                    <TableCell className="tabular-nums">{v.gestationWeeks}</TableCell>
                    <TableCell className={highBp ? "font-semibold whitespace-nowrap text-destructive-foreground tabular-nums" : "tabular-nums"}>
                      {v.systolic}/{v.diastolic}
                      {highBp && " (high)"}
                    </TableCell>
                    <TableCell className="tabular-nums">{v.weightKg ? `${v.weightKg} kg` : "–"}</TableCell>
                    <TableCell className="tabular-nums">{v.fundalHeightCm ? `${v.fundalHeightCm} cm` : "–"}</TableCell>
                    <TableCell className="tabular-nums">{v.fetalHeartRate ?? "–"}</TableCell>
                    <TableCell>{v.presentation ? PRESENTATION[v.presentation] : "–"}</TableCell>
                    <TableCell>{v.proteinuria === "nil" ? "Nil" : v.proteinuria}</TableCell>
                    <TableCell className={lowHb ? "font-semibold whitespace-nowrap text-destructive-foreground tabular-nums" : "tabular-nums"}>
                      {v.haemoglobin ?? "–"}
                      {lowHb && " (low)"}
                    </TableCell>
                    <TableCell className="max-w-64 min-w-48 text-sm whitespace-normal text-muted-foreground">
                      {[v.vaginalBleeding && "Bleeding.", v.reducedFetalMovements && "Reduced movements.", v.oedema && "Oedema.", richTextToPlain(v.note)].filter(Boolean).join(" ") || "–"}
                      <span className="block text-xs">{detail.names[v.seenBy]}</span>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </PanelCard>
  );
}

function PregnancySkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading pregnancy">
      <Skeleton className="h-6 w-28" />
      <Skeleton className="h-44 rounded-xl" />
      <Skeleton className="h-72 rounded-xl" />
    </div>
  );
}
