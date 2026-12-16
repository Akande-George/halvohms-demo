"use client";

import { PERMANENT_NOTE, SummaryList, useConfirm } from "@/components/molecules/confirm-provider";
import { useState } from "react";
import { Pill } from "lucide-react";
import { recordAdministration, type ChartDose, type InpatientView } from "@/lib/data";
import type { MedicationRequest } from "@/lib/types";
import { richTextToPlain } from "@/lib/utils/rich-text";
import { formatDateTime, formatTime, lagosDate } from "@/lib/utils/time";
import { StatusBadge, type Tone } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { PanelCard } from "@/components/molecules/panel-card";
import { Button } from "@/components/ui/button";
import { DoseDialog } from "./dose-dialog";
import { ScheduleDialog } from "./schedule-dialog";

const STATUS: Record<string, { label: string; tone: Tone }> = {
  given: { label: "Given", tone: "ok" },
  refused: { label: "Refused", tone: "warn" },
  held: { label: "Held", tone: "neutral" },
  missed: { label: "Missed", tone: "danger" },
};

/**
 * The medication administration record (MAR). Shows doses from the last
 * 12 hours and the next 24; "Show all" opens the whole stay. Prescriptions
 * not yet on the chart can be added with a schedule.
 */
export function DrugChartCard({ view, onError }: { view: InpatientView; onError: (e: Error | null) => void }) {
  const [all, setAll] = useState(false);
  const [scheduling, setScheduling] = useState<MedicationRequest | null>(null);
  const [notGiven, setNotGiven] = useState<ChartDose | null>(null);
  const confirm = useConfirm();
  const now = view.asOf;

  const shown = all ? view.doses : view.doses.filter((d) => {
    const t = Date.parse(d.dose.scheduledAt);
    return (t > now - 12 * 3_600_000 && t < now + 24 * 3_600_000) || (d.dose.adminStatus === "due" && t < now);
  });
  // Once discharged there is nothing left to chart
  const notCharted = view.discharged ? [] : view.prescriptions.filter((p) => !p.onChart && !view.doses.some((d) => d.dose.medicationRequestId === p.request.id));

  const give = async (d: ChartDose) => {
    // A dose marked as given cannot be taken back, so check the right medicine first
    const ok = await confirm({
      title: "Mark this dose as given?",
      description: PERMANENT_NOTE,
      confirmLabel: "Given",
      kind: "permanent",
      details: <SummaryList rows={[["Medicine", d.drug], ["Dose", d.instruction], ["Patient", view.patient.name]]} />,
    });
    if (!ok) return;
    try {
      recordAdministration(d.dose.id, "given");
      onError(null);
    } catch (e) {
      onError(e as Error);
    }
  };

  // Group by Lagos calendar day
  const days = new Map<string, ChartDose[]>();
  for (const d of shown) {
    const day = lagosDate(d.dose.scheduledAt);
    days.set(day, [...(days.get(day) ?? []), d]);
  }
  const today = lagosDate();

  return (
    <PanelCard
      title="Drug chart"
      description="Medication administration record"
      action={
        view.doses.length > 0 && (
          <Button size="sm" variant="ghost" onClick={() => setAll(!all)}>
            {all ? "Show around now" : "Show whole stay"}
          </Button>
        )
      }
    >
      {notCharted.length > 0 && (
        <ul className="divide-y border-t bg-warning-tint/40">
          {notCharted.map(({ request: r }) => (
            <li key={r.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
              <span className="min-w-0 flex-1 text-sm">
                <span className="font-medium">
                  {r.genericName} {r.strength}
                </span>{" "}
                <span className="text-muted-foreground">
                  · {r.dose}, {r.frequency}, {r.route}
                </span>
                <span className="block text-xs text-warning-foreground">Prescribed, not yet on the drug chart</span>
              </span>
              {view.can.schedule && (
                <Button size="sm" onClick={() => setScheduling(r)}>
                  Add to drug chart
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      {shown.length === 0 ? (
        <EmptyState icon={Pill} title={view.doses.length ? "No doses around now" : "No medicines on the drug chart"}>
          {view.prescriptions.length === 0 && view.can.wardRound ? "Prescribe from the ward round, then add the medicine to the chart." : undefined}
        </EmptyState>
      ) : (
        [...days.entries()].map(([day, doses]) => (
          <div key={day}>
            <p className="border-t bg-muted/50 px-5 py-1.5 text-xs font-semibold text-muted-foreground">{day === today ? "Today" : formatDateTime(doses[0].dose.scheduledAt).split(",")[0]}</p>
            <ul className="divide-y">
              {doses.map((d) => {
                const t = Date.parse(d.dose.scheduledAt);
                const due = d.dose.adminStatus === "due";
                const overdue = due && t < now - 60 * 60_000;
                const dueNow = due && !overdue && t <= now + 60 * 60_000;
                return (
                  <li key={d.dose.id} className="flex flex-wrap items-center gap-3 px-5 py-2.5">
                    <span className="w-12 font-mono text-sm tabular-nums">{formatTime(d.dose.scheduledAt)}</span>
                    <span className="min-w-0 flex-1 text-sm">
                      <span className="font-medium">{d.drug}</span> <span className="text-muted-foreground">· {d.instruction}</span>
                      {/* A short line under the drug, so the note is shown as plain text */}
                      {d.dose.note && <span className="block text-xs text-muted-foreground">{richTextToPlain(d.dose.note)}</span>}
                      {d.givenBy && d.dose.administeredAt && (
                        <span className="block text-xs text-muted-foreground">
                          by {d.givenBy} at {formatTime(d.dose.administeredAt)}
                        </span>
                      )}
                    </span>
                    {due ? (
                      <>
                        {overdue && <StatusBadge tone="danger">Overdue</StatusBadge>}
                        {dueNow && <StatusBadge tone="warn">Due now</StatusBadge>}
                        {view.can.doses && (dueNow || overdue) && (
                          <>
                            <Button size="sm" onClick={() => give(d)}>
                              Give
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => setNotGiven(d)}>
                              Not given
                            </Button>
                          </>
                        )}
                        {!dueNow && !overdue && <StatusBadge tone="neutral">Due</StatusBadge>}
                      </>
                    ) : (
                      <StatusBadge tone={STATUS[d.dose.adminStatus].tone}>{STATUS[d.dose.adminStatus].label}</StatusBadge>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))
      )}
      <ScheduleDialog request={scheduling} onClose={() => setScheduling(null)} />
      <DoseDialog dose={notGiven} onClose={() => setNotGiven(null)} />
    </PanelCard>
  );
}
