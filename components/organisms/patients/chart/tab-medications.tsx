import { Pill, TriangleAlert } from "lucide-react";
import type { PatientChart } from "@/lib/data";
import { formatDate } from "@/lib/utils/time";
import { CodeChip } from "@/components/atoms/code-chip";
import { StatusBadge, type Tone } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { Card } from "@/components/ui/card";
import { InjectionCourses } from "@/components/organisms/injections/injection-courses";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const DISPENSE: Record<string, { label: string; tone: Tone }> = {
  pending: { label: "Waiting at pharmacy", tone: "warn" },
  "partly-dispensed": { label: "Partly dispensed", tone: "info" },
  dispensed: { label: "Dispensed", tone: "ok" },
};

/**
 * Medications: prescriptions (generic name first, strength and form, ATC code,
 * dose, and whether the pharmacy has dispensed them), then clinic injection courses.
 */
export function MedicationsTab({ chart }: { chart: PatientChart }) {
  return (
    <div className="space-y-4">
      <PrescriptionTable chart={chart} />
      <InjectionCourses patientId={chart.patient.id} patientName={`${chart.patient.name.given} ${chart.patient.name.family}`} />
    </div>
  );
}

function PrescriptionTable({ chart }: { chart: PatientChart }) {
  if (chart.prescriptions.length === 0) {
    return (
      <Card className="shadow-soft ring-border">
        <EmptyState icon={Pill} title="No prescriptions yet" />
      </Card>
    );
  }
  return (
    <Card className="shadow-soft gap-0 overflow-hidden py-0 ring-border">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/60 hover:bg-muted/60">
            <TableHead className="pl-5">Medication</TableHead>
            <TableHead>How to take</TableHead>
            <TableHead className="hidden lg:table-cell">Prescribed</TableHead>
            <TableHead className="pr-5">Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {chart.prescriptions.map((rx) => {
            const cancelled = rx.requestStatus === "cancelled";
            return (
              <TableRow key={rx.id} className={cancelled ? "opacity-60" : undefined}>
                <TableCell className="py-3 pl-5 whitespace-normal">
                  <p className="text-sm font-semibold text-foreground">
                    {rx.genericName} {rx.strength}
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    <span className="capitalize">{rx.form}</span> · <CodeChip>ATC {rx.medication.code}</CodeChip>
                  </p>
                  {rx.overriddenWarnings?.map((w) => (
                    <p key={w.warning} className="mt-1 flex items-start gap-1 text-xs text-warning-foreground">
                      <TriangleAlert aria-hidden className="mt-0.5 size-3 shrink-0" /> Warning overridden: {w.warning}. Reason: {w.reason}
                    </p>
                  ))}
                </TableCell>
                <TableCell className="text-sm whitespace-normal">
                  {rx.dose} {rx.frequency}, {rx.route}, for {rx.durationDays} {rx.durationDays === 1 ? "day" : "days"}
                  <span className="block text-xs text-muted-foreground">Quantity {rx.quantity}</span>
                </TableCell>
                <TableCell className="hidden text-sm text-muted-foreground lg:table-cell">
                  {formatDate(rx.authoredAt)}
                  <span className="block text-xs">{chart.names[rx.requesterId]}</span>
                </TableCell>
                <TableCell className="pr-5">
                  {cancelled ? <StatusBadge>Cancelled</StatusBadge> : <StatusBadge tone={DISPENSE[rx.dispenseStatus].tone}>{DISPENSE[rx.dispenseStatus].label}</StatusBadge>}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </Card>
  );
}
