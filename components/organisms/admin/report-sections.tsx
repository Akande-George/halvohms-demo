"use client";

import { Download } from "lucide-react";
import { recordReportExport, type GroupReport } from "@/lib/data";
import { downloadCsv, toCsv } from "@/lib/utils/csv";
import { formatNairaWhole, koboToNaira } from "@/lib/utils/money";
import { BarList } from "@/components/molecules/bar-list";
import { PanelCard } from "@/components/molecules/panel-card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type Cell = string | number | null | undefined;

/** A titled table with an optional chart above it and a CSV download. */
function ReportTable({ title, description, file, header, rows, canExport, chart }: { title: string; description?: string; file: string; header: string[]; rows: Cell[][]; canExport: boolean; chart?: React.ReactNode }) {
  const action = canExport && rows.length > 0 && (
    <Button
      size="sm"
      variant="outline"
      onClick={() => {
        recordReportExport(title, rows.length);
        downloadCsv(`${file}.csv`, toCsv(header, rows));
      }}
    >
      <Download aria-hidden /> CSV
    </Button>
  );
  return (
    <PanelCard title={title} description={description} action={action || undefined}>
      {rows.length === 0 ? (
        <p className="border-t px-5 py-6 text-sm text-muted-foreground">Nothing in this period.</p>
      ) : (
        <>
          {chart && <div className="border-t px-5 py-4">{chart}</div>}
          <div className="overflow-x-auto border-t">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/60 hover:bg-muted/60">
                  {header.map((h, i) => (
                    <TableHead key={h} className={i === 0 ? "pl-5" : "text-right"}>
                      {h}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row, r) => (
                  <TableRow key={r}>
                    {row.map((cell, i) => (
                      <TableCell key={i} className={i === 0 ? "pl-5 font-medium" : "text-right tabular-nums"}>
                        {cell ?? "None yet"}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </PanelCard>
  );
}

const naira = (kobo: number) => formatNairaWhole(kobo);

export function ActivitySection({ report }: { report: GroupReport }) {
  const rows = report.activity.map((r) => [r.name, r.visits, r.newPatients, r.admissions, r.discharges, `${r.occupancyPercent}%`, r.averageStayDays, r.labTests, r.labTurnaroundHours, r.dispensed]);
  return (
    <ReportTable
      title="Patient activity"
      description={`Last ${report.days} days. Bed use is as of now.`}
      file={`activity-${report.days}-days`}
      header={["Facility", "Visits", "New patients", "Admitted", "Discharged", "Beds in use", "Average stay (days)", "Lab results", "Lab turnaround (hours)", "Medicines dispensed"]}
      rows={rows}
      canExport={report.canExport}
      chart={<BarList label="Visits by facility" items={report.activity.map((r) => ({ key: r.facilityId, name: r.name, value: r.visits }))} format={(n) => `${n} visits`} />}
    />
  );
}

export function MoneySection({ report }: { report: GroupReport }) {
  const rows = report.money.map((r) => [r.name, naira(r.billedKobo), naira(r.collectedKobo), naira(r.outstandingKobo), naira(r.claimsAwaitingKobo)]);
  return (
    <ReportTable
      title="Money"
      description={`Billed and collected in the last ${report.days} days. Outstanding and claims are today's totals.`}
      file={`money-${report.days}-days`}
      header={["Facility", "Billed", "Collected", "Patients still owe", "Claims awaiting payment"]}
      rows={rows}
      canExport={report.canExport}
      chart={<BarList label="Money collected by facility" items={report.money.map((r) => ({ key: r.facilityId, name: r.name, value: koboToNaira(r.collectedKobo) }))} format={(n) => `₦${n.toLocaleString("en-NG", { maximumFractionDigits: 0 })}`} />}
    />
  );
}

export function PayerSection({ report }: { report: GroupReport }) {
  const rows = report.payers.map((p) => [p.name, p.counts.draft, p.counts.submitted, p.counts.queried, p.counts.approved, p.counts.rejected, p.counts.paid, naira(p.claimedKobo), naira(p.approvedKobo), naira(p.paidKobo)]);
  return (
    <ReportTable
      title={report.payerName ? `Claims to ${report.payerName}` : "Claims by HMO and scheme"}
      description={`Claims raised in the last ${report.days} days, by where they are now.`}
      file={`claims-${report.days}-days`}
      header={["HMO or scheme", "Draft", "Submitted", "Queried", "Approved", "Rejected", "Paid", "Claimed", "Approved value", "Paid value"]}
      rows={rows}
      canExport={report.canExport}
    />
  );
}

export function DiagnosesSection({ report }: { report: GroupReport }) {
  return (
    <ReportTable
      title="Most common diagnoses"
      description={`ICD-10, last ${report.days} days`}
      file={`diagnoses-${report.days}-days`}
      header={["Diagnosis", "ICD-10", "Patients"]}
      rows={report.diagnoses.map((d) => [d.display, d.code, d.count])}
      canExport={report.canExport}
      chart={<BarList label="Diagnoses" items={report.diagnoses.map((d) => ({ key: d.code, name: d.display, value: d.count }))} />}
    />
  );
}

export function StaffingSection({ report }: { report: GroupReport }) {
  return (
    <ReportTable
      title="Staffing"
      description="Counted at each person's main facility. Attendance covers the period's working days."
      file={`staffing-${report.days}-days`}
      header={["Facility", "Staff", "Licensed clinicians", "On leave today", "Licence alerts", "Attendance", "Largest roles"]}
      rows={report.staffing.map((s) => [s.name, s.headcount, s.clinical, s.onLeave, s.licenceAlerts, s.attendancePercent === null ? null : `${s.attendancePercent}%`, s.byRole.slice(0, 3).map((r) => `${r.label} ${r.count}`).join(", ")])}
      canExport={report.canExport}
    />
  );
}
