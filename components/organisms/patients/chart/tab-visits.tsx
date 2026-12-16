import { BedDouble, ChevronDown, FileClock } from "lucide-react";
import type { PatientChart } from "@/lib/data";
import type { Encounter } from "@/lib/types";
import { richTextToPlain } from "@/lib/utils/rich-text";
import { formatDate, formatDateTime } from "@/lib/utils/time";
import { CodeChip } from "@/components/atoms/code-chip";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { Card } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { RichText } from "@/components/ui/rich-text";
import { ENCOUNTER_CLASS, ENCOUNTER_STATUS, ORDER_STAGE } from "./status-labels";

const SOAP_PARTS = [
  ["subjective", "What the patient said"],
  ["objective", "Examination"],
  ["assessment", "Assessment"],
  ["plan", "Plan"],
] as const;

function VisitCard({ encounter, chart, index }: { encounter: Encounter; chart: PatientChart; index: number }) {
  const diagnoses = chart.conditions.filter((c) => c.encounterId === encounter.id);
  const orders = chart.orders.filter((o) => o.encounterId === encounter.id);
  const stay = encounter.hospitalisation;
  const hasDetail = Boolean(encounter.soap || orders.length || stay);

  return (
    <Card className="shadow-soft gap-0 py-0 ring-border">
      <Collapsible defaultOpen={index === 0}>
        <div className="flex flex-wrap items-start gap-3 p-5">
          <div className="w-28 shrink-0">
            <p className="text-sm font-semibold text-foreground">{formatDate(encounter.periodStart)}</p>
            <p className="text-xs text-muted-foreground">{formatDateTime(encounter.periodStart).split(", ").pop()}</p>
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-foreground">{encounter.reason}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {(encounter.practitionerId ? chart.names[encounter.practitionerId] : "Doctor to be assigned")} · {chart.names[encounter.facilityId]}
            </p>
            {diagnoses.length > 0 && (
              <p className="mt-2 flex flex-wrap gap-1.5">
                {diagnoses.map((d) => (
                  <span key={d.id} className="inline-flex items-center gap-1.5 rounded-md bg-muted px-2 py-0.5 text-xs text-foreground">
                    <CodeChip className="border-0 bg-transparent px-0">{d.code.code}</CodeChip> {d.code.display}
                  </span>
                ))}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge tone={ENCOUNTER_CLASS[encounter.class].tone}>{ENCOUNTER_CLASS[encounter.class].label}</StatusBadge>
            <StatusBadge tone={ENCOUNTER_STATUS[encounter.encounterStatus].tone} dot={false}>
              {ENCOUNTER_STATUS[encounter.encounterStatus].label}
            </StatusBadge>
            {hasDetail && (
              <CollapsibleTrigger className="group/visit ml-1 inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-primary hover:bg-accent">
                Details <ChevronDown aria-hidden className="size-3.5 transition group-data-[state=open]/visit:rotate-180" />
              </CollapsibleTrigger>
            )}
          </div>
        </div>
        {hasDetail && (
          <CollapsibleContent>
            <div className="grid gap-4 border-t px-5 py-4 md:grid-cols-2">
              {stay && (
                <div className="rounded-xl border border-info/20 bg-info-tint p-3 md:col-span-2">
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-info-foreground">
                    <BedDouble aria-hidden className="size-4" /> {chart.names[stay.wardId]}
                  </p>
                  <p className="mt-1 text-xs text-foreground">
                    Admitted {formatDateTime(stay.admittedAt)} for {richTextToPlain(stay.admissionReason).toLowerCase()}
                    {stay.dischargedAt ? `. Discharged ${formatDateTime(stay.dischargedAt)} (${stay.dischargeDisposition}).` : ". Still on the ward."}
                  </p>
                  {stay.dischargeSummary && <RichText value={stay.dischargeSummary} className="mt-2 text-sm text-foreground" />}
                </div>
              )}
              {encounter.soap &&
                SOAP_PARTS.map(([key, label]) => (
                  <div key={key}>
                    <p className="text-xs font-medium text-muted-foreground">{label}</p>
                    <RichText value={encounter.soap![key] || "–"} className="mt-0.5 text-sm text-foreground" />
                  </div>
                ))}
              {orders.length > 0 && (
                <div className="md:col-span-2">
                  <p className="text-xs font-medium text-muted-foreground">Orders</p>
                  <ul className="mt-1.5 space-y-1.5">
                    {orders.map((o) => (
                      <li key={o.id} className="flex flex-wrap items-center gap-2 text-sm">
                        <CodeChip>{o.code.code}</CodeChip>
                        <span className="flex-1 text-foreground">{o.code.display}</span>
                        {o.priority !== "routine" && <StatusBadge tone={o.priority === "stat" ? "danger" : "warn"}>{o.priority === "stat" ? "STAT" : "Urgent"}</StatusBadge>}
                        <StatusBadge tone={ORDER_STAGE[o.stage].tone}>{ORDER_STAGE[o.stage].label}</StatusBadge>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </CollapsibleContent>
        )}
      </Collapsible>
    </Card>
  );
}

/** Every visit and admission, newest first. */
export function VisitsTab({ chart }: { chart: PatientChart }) {
  if (chart.encounters.length === 0) {
    return (
      <Card className="shadow-soft ring-border">
        <EmptyState icon={FileClock} title="No visits yet">
          Visits appear here once the patient is checked in.
        </EmptyState>
      </Card>
    );
  }
  return (
    <div className="space-y-3">
      {chart.encounters.map((e, i) => (
        <VisitCard key={e.id} encounter={e} chart={chart} index={i} />
      ))}
    </div>
  );
}
