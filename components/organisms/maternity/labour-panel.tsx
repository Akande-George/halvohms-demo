"use client";

import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { DELIVERY_MODE_LABEL, type PregnancyDetail } from "@/lib/data";
import { richTextToPlain } from "@/lib/utils/rich-text";
import { formatDateTime, formatTime } from "@/lib/utils/time";
import { StatusBadge } from "@/components/atoms/status-badge";
import { PanelCard } from "@/components/molecules/panel-card";
import { PartographChart } from "@/components/molecules/partograph-chart";
import { InfoList } from "@/components/molecules/info-list";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const LIQUOR = { intact: "Intact", clear: "Clear", meconium: "Meconium", "blood-stained": "Blood-stained" } as const;
const PERINEUM = { intact: "Intact", "first-degree-tear": "First-degree tear", "second-degree-tear": "Second-degree tear", episiotomy: "Episiotomy", "not-applicable": "Not applicable" } as const;

/** The partograph (chart, warnings and every check), then the birth once it is recorded. */
export function LabourPanel({ detail }: { detail: PregnancyDetail }) {
  const labour = detail.labour!;
  const delivery = labour.delivery;
  return (
    <div className="space-y-5">
      {delivery && (
        <PanelCard title="Birth" description={`${formatDateTime(delivery.at)} · delivered by ${detail.names[delivery.deliveredBy] ?? "staff"}`}>
          <div className="space-y-4 px-5 pb-5">
            <InfoList
              items={[
                { label: "Mode", value: DELIVERY_MODE_LABEL[delivery.mode] },
                { label: "Blood loss", value: `${delivery.bloodLossMl} mL` },
                { label: "Perineum", value: PERINEUM[delivery.perineum] },
                // InfoList shows each value on one line, so the note is shown as plain text
                { label: "Note", value: richTextToPlain(delivery.note) },
              ]}
            />
            <ul className="grid gap-2 sm:grid-cols-2">
              {delivery.babies.map((b, i) => (
                <li key={i} className="space-y-1 rounded-lg border p-3 text-sm">
                  <p className="font-medium">
                    {b.patientId ? (
                      <Link href={`/patients/${b.patientId}?tab=immunisations`} className="text-primary hover:underline">
                        {detail.names[b.patientId] ?? "Baby"}
                      </Link>
                    ) : (
                      "Stillbirth"
                    )}
                  </p>
                  <p className="text-muted-foreground">
                    {b.sex === "female" ? "Girl" : "Boy"} · {(b.weightGrams / 1000).toFixed(2)} kg · Apgar {b.apgar1} and {b.apgar5}
                  </p>
                  {b.outcome === "live-birth" && b.weightGrams < 2500 && <StatusBadge tone="warn">Low birth weight</StatusBadge>}
                </li>
              ))}
            </ul>
          </div>
        </PanelCard>
      )}

      {detail.warnings.map((w) => (
        <Alert key={w.message} className={w.level === "danger" ? "border-destructive/25 bg-destructive-tint text-destructive-foreground" : "border-warning/30 bg-warning-tint text-warning-foreground"}>
          <AlertTriangle aria-hidden />
          <AlertDescription className={w.level === "danger" ? "text-destructive-foreground" : "text-warning-foreground"}>{w.message}</AlertDescription>
        </Alert>
      ))}

      <PanelCard title="Partograph" description={`Admitted ${formatDateTime(labour.admittedAt)}${labour.activePhaseAt ? ` · active labour from ${formatTime(labour.activePhaseAt)}` : " · not yet in active labour (under 4 cm)"}`}>
        <div className="space-y-4 px-5 pb-5">
          <PartographChart admittedAt={labour.admittedAt} activePhaseAt={labour.activePhaseAt} entries={labour.entries} />
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Time</TableHead>
                  <TableHead>Cervix</TableHead>
                  <TableHead>Fetal heart</TableHead>
                  <TableHead>Contractions</TableHead>
                  <TableHead>Liquor</TableHead>
                  <TableHead>BP</TableHead>
                  <TableHead>By</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {[...labour.entries].reverse().map((e) => {
                  const fetalAlarm = e.fetalHeartRate < 110 || e.fetalHeartRate > 160;
                  return (
                    <TableRow key={e.at}>
                      <TableCell>{formatDateTime(e.at)}</TableCell>
                      <TableCell className="tabular-nums">{e.dilatationCm} cm</TableCell>
                      <TableCell className={fetalAlarm ? "font-semibold text-destructive-foreground tabular-nums" : "tabular-nums"}>
                        {e.fetalHeartRate}/min{fetalAlarm && " (abnormal)"}
                      </TableCell>
                      <TableCell className="tabular-nums">{e.contractionsPer10Min} in 10 min</TableCell>
                      <TableCell>{e.liquor ? LIQUOR[e.liquor] : "–"}</TableCell>
                      <TableCell className="tabular-nums">{e.systolic ? `${e.systolic}/${e.diastolic}` : "–"}</TableCell>
                      <TableCell className="text-muted-foreground">{detail.names[e.recordedBy] ?? ""}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </div>
      </PanelCard>
    </div>
  );
}
