"use client";

import { useState } from "react";
import { Syringe } from "lucide-react";
import { getImmunisationRecord, type DoseStatus, type ScheduleRow } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import { richTextToPlain } from "@/lib/utils/rich-text"; // the "not given" reason is one short line
import { formatDate } from "@/lib/utils/time";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { DoseDialog } from "./dose-dialog";

const STATUS: Record<DoseStatus, { label: string; tone: "ok" | "warn" | "danger" | "neutral" | "info" }> = {
  given: { label: "Given", tone: "ok" },
  due: { label: "Due", tone: "warn" },
  overdue: { label: "Overdue", tone: "danger" },
  upcoming: { label: "Not yet due", tone: "neutral" },
  missed: { label: "Missed", tone: "neutral" },
};

/**
 * A patient's immunisation card, like the Nigerian child health card:
 * every dose on the NPI schedule, grouped by visit, with its status.
 */
export function ImmunisationCard({ patientId, patientName, canRecord }: { patientId: string; patientName: string; canRecord: boolean }) {
  const { data: record, error } = useData(() => getImmunisationRecord(patientId), [patientId]);
  const [recording, setRecording] = useState<ScheduleRow | null>(null);
  if (error) return <ErrorState error={error} />;
  if (!record) return <Skeleton className="h-64 rounded-xl" aria-label="Loading immunisations" />;

  if (record.rows.length === 0) {
    return (
      <Card className="shadow-soft ring-border">
        <EmptyState icon={Syringe} title="No routine vaccines on the schedule">
          The NPI schedule covers children under 5, girls aged 9 to 14 (HPV) and pregnant women (Td).
        </EmptyState>
      </Card>
    );
  }

  // Keep the schedule's order: birth, 6 weeks, 10 weeks …
  const visits = [...new Set(record.rows.map((r) => r.dose.visit))];
  return (
    <>
      <p className="mb-3 text-sm text-muted-foreground">
        {record.overdue > 0 && <span className="font-medium text-destructive-foreground">{record.overdue} overdue. </span>}
        {record.due > 0 && <span className="font-medium text-warning-foreground">{record.due} due now. </span>}
        {record.overdue + record.due === 0 && "Nothing due today. "}
        Routine NPI vaccines are free, so they are not billed.
      </p>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {visits.map((visit) => {
          const rows = record.rows.filter((r) => r.dose.visit === visit);
          return (
            <Card key={visit} className="shadow-soft gap-3 p-4 ring-border">
              <h3 className="text-sm font-semibold">{visit}</h3>
              <ul className="space-y-2.5">
                {rows.map((row) => (
                  <li key={row.dose.id} className="flex items-start justify-between gap-3">
                    <div className="min-w-0 text-sm">
                      <p className="font-medium">{row.label}</p>
                      <p className="text-xs text-muted-foreground">
                        {row.given
                          ? `${formatDate(row.given.occurrenceAt)}${row.given.lotNumber ? ` · batch ${row.given.lotNumber}` : ""}${row.given.reportedFromCard ? " · from card" : ""}`
                          : row.dueDate
                            ? `Due ${formatDate(row.dueDate)}`
                            : "Due 4 weeks after Td 1"}
                      </p>
                      {row.notGiven && <p className="text-xs text-muted-foreground">Last time not given: {richTextToPlain(row.notGiven.statusReason)}</p>}
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <StatusBadge tone={STATUS[row.status].tone}>{STATUS[row.status].label}</StatusBadge>
                      {canRecord && row.status !== "given" && row.status !== "missed" && (
                        <Button variant="outline" size="sm" className="h-7" onClick={() => setRecording(row)} aria-label={`Record ${row.label}`}>
                          Record
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          );
        })}
      </div>
      <DoseDialog patientId={patientId} patientName={patientName} row={recording} onClose={() => setRecording(null)} />
    </>
  );
}
