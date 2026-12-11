"use client";

import { useState } from "react";
import Link from "next/link";
import { Syringe } from "lucide-react";
import { getInjectionClinic, SITE_LABEL, type ClinicDoseRow } from "@/lib/data";
import { can } from "@/lib/permissions";
import { useData, useSession } from "@/lib/hooks/use-data";
import { formatDate, formatTime } from "@/lib/utils/time";
import { CodeChip } from "@/components/atoms/code-chip";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { PageHeader } from "@/components/molecules/page-header";
import { PanelCard } from "@/components/molecules/panel-card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { DOSE_STATE } from "./dose-tone";
import { RecordInjectionDialog, type InjectionToGive } from "./record-injection-dialog";

function DoseList({ rows, empty, canGive, onGive }: { rows: ClinicDoseRow[]; empty: string; canGive: boolean; onGive: (item: InjectionToGive) => void }) {
  if (rows.length === 0) return <p className="px-5 pb-4 text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="divide-y border-t">
      {rows.map((r) => (
        <li key={r.dose.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3">
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2">
              <Link href={`/patients/${r.patientId}?tab=medications`} className="font-semibold hover:text-primary">
                {r.patientName}
              </Link>
              <CodeChip>{r.mrn}</CodeChip>
            </p>
            <p className="text-sm text-muted-foreground">
              {r.medication} · dose {r.dose.doseNumber} of {r.totalDoses}
              {r.state === "missed" && ` · was due ${formatDate(r.dose.scheduledDate)}`}
              {r.state === "given" && ` · ${formatTime(r.dose.givenAt!)} by ${r.givenByName}, ${r.dose.site ? SITE_LABEL[r.dose.site].toLowerCase() : ""}`}
            </p>
          </div>
          <StatusBadge tone={DOSE_STATE[r.state].tone}>{DOSE_STATE[r.state].label}</StatusBadge>
          {canGive && r.state !== "given" && (
            <Button size="sm" onClick={() => onGive({ dose: r.dose, patientName: r.patientName, medication: r.medication, totalDoses: r.totalDoses })} aria-label={`Record injection for ${r.patientName}`}>
              Record injection
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}

/** The injection clinic: patients who come in for a booked injection today, and who is overdue. */
export function InjectionClinic() {
  const { user, session } = useSession();
  const scope = session?.activeFacility ?? "all";
  const { data, error } = useData(() => getInjectionClinic(scope), [scope]);
  const [giving, setGiving] = useState<InjectionToGive | null>(null);
  if (!user) return null;
  const canGive = can(user, "medication-administration", "create");
  const header = <PageHeader title="Injection clinic" description="Patients booked for an injection today, and anyone who missed one in the last 30 days. Doses are given in order." />;
  if (error) return <ErrorState error={error} />;
  if (!data)
    return (
      <>
        {header}
        <Skeleton className="h-64 rounded-2xl" aria-busy="true" />
      </>
    );
  const nothing = data.due.length + data.overdue.length + data.givenToday.length === 0;
  return (
    <>
      {header}
      {nothing ? (
        <PanelCard title="Today">
          <EmptyState icon={Syringe} title="No injections booked today" />
        </PanelCard>
      ) : (
        <div className="space-y-4">
          <PanelCard title={`Due today (${data.due.length})`}>
            <DoseList rows={data.due} empty="Nobody else is due today." canGive={canGive} onGive={setGiving} />
          </PanelCard>
          <PanelCard title={`Overdue (${data.overdue.length})`} description="Missed their date. Give it when they come, or call them.">
            <DoseList rows={data.overdue} empty="Nobody is overdue." canGive={canGive} onGive={setGiving} />
          </PanelCard>
          <PanelCard title={`Given today (${data.givenToday.length})`}>
            <DoseList rows={data.givenToday} empty="None given yet today." canGive={false} onGive={setGiving} />
          </PanelCard>
        </div>
      )}
      <RecordInjectionDialog item={giving} onClose={() => setGiving(null)} />
    </>
  );
}
