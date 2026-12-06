"use client";

import { useState } from "react";
import { Activity, Banknote, FileCheck2, FileClock, Users } from "lucide-react";
import { getFacility, getGroupReport, REPORT_PERIODS, type ReportPeriod } from "@/lib/data";
import { useData, useSession } from "@/lib/hooks/use-data";
import { formatDate } from "@/lib/utils/time";
import { formatNairaWhole } from "@/lib/utils/money";
import { cn } from "@/lib/utils/cn";
import { ErrorState } from "@/components/molecules/error-state";
import { PageHeader } from "@/components/molecules/page-header";
import { StatTile } from "@/components/molecules/stat-tile";
import { Skeleton } from "@/components/ui/skeleton";
import { ActivitySection, DiagnosesSection, MoneySection, PayerSection, StaffingSection } from "./report-sections";

/** Cross-facility reports. Uses the facility switcher: "All facilities" gives the group roll-up. */
export function ReportsDesk() {
  const { session } = useSession();
  const scope = session?.activeFacility ?? "all";
  const [days, setDays] = useState<ReportPeriod>(30);
  const { data: report, error } = useData(() => getGroupReport(scope, days), [scope, days]);

  if (error) return <ErrorState error={error} />;
  const where = scope === "all" ? "Every facility you can see" : getFacility(scope).name;
  const periodPicker = (
    <div role="group" aria-label="Period" className="flex gap-1 rounded-xl bg-card p-1 shadow-soft ring-1 ring-border">
      {REPORT_PERIODS.map((d) => (
        <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)} className={cn("h-9 rounded-lg px-3 text-sm font-medium", days === d ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
          {d} days
        </button>
      ))}
    </div>
  );
  const header = <PageHeader title="Reports" description={report ? `${where}, from ${formatDate(report.from)} to today.` : "Figures across the group."} actions={periodPicker} />;
  if (!report) {
    return (
      <>
        {header}
        <div className="space-y-5" aria-busy="true" aria-label="Loading reports">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-[104px] rounded-xl" />
            ))}
          </div>
          <Skeleton className="h-80 rounded-2xl" />
        </div>
      </>
    );
  }

  const s = report.sections;
  const sum = <T,>(rows: T[], pick: (r: T) => number) => rows.reduce((n, r) => n + pick(r), 0);
  const paidCount = sum(report.payers, (p) => p.counts.paid);
  return (
    <>
      {header}
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {s.activity && <StatTile icon={Activity} tone="brand" label="Visits" value={String(sum(report.activity, (r) => r.visits))} hint={`${sum(report.activity, (r) => r.admissions)} admitted`} />}
          {s.money && <StatTile icon={Banknote} tone="ok" label="Collected" value={formatNairaWhole(sum(report.money, (r) => r.collectedKobo))} hint={`${formatNairaWhole(sum(report.money, (r) => r.outstandingKobo))} still owed`} index={1} />}
          {(s.money || s.payer) && <StatTile icon={FileClock} tone="warn" label="Claims waiting" value={String(sum(report.payers, (p) => p.counts.submitted + p.counts.queried))} hint="Submitted or queried" index={2} />}
          {(s.money || s.payer) && <StatTile icon={FileCheck2} tone="info" label="Claims paid" value={formatNairaWhole(sum(report.payers, (p) => p.paidKobo))} hint={`${paidCount} ${paidCount === 1 ? "claim" : "claims"}`} index={3} />}
          {s.staffing && <StatTile icon={Users} tone="brand" label="Staff" value={String(sum(report.staffing, (r) => r.headcount))} hint={`${sum(report.staffing, (r) => r.licenceAlerts)} licence alerts`} index={1} />}
          {s.payer && report.preAuths && <StatTile icon={FileClock} tone="info" label="Pre-authorisations to decide" value={String(report.preAuths.requested)} hint={`${report.preAuths.approved} approved, ${report.preAuths.denied} denied`} />}
        </div>
        {s.activity && <ActivitySection report={report} />}
        {s.money && <MoneySection report={report} />}
        {(s.money || s.payer) && <PayerSection report={report} />}
        {s.diagnoses && <DiagnosesSection report={report} />}
        {s.staffing && <StaffingSection report={report} />}
      </div>
    </>
  );
}
