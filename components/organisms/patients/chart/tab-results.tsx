import { FlaskConical, Hourglass } from "lucide-react";
import type { PatientChart } from "@/lib/data";
import { unitLabel } from "@/lib/codes/loinc";
import type { Observation } from "@/lib/types";
import { formatDateTime } from "@/lib/utils/time";
import { CodeChip } from "@/components/atoms/code-chip";
import { ResultFlag } from "@/components/atoms/result-flag";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { PanelCard } from "@/components/molecules/panel-card";
import { Card } from "@/components/ui/card";
import { RichText } from "@/components/ui/rich-text";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ORDER_STAGE } from "./status-labels";

/** "3.5 – 5" or the range's own text, like "< 200". */
function rangeText(o: Observation): string {
  const r = o.referenceRange;
  if (!r) return "";
  if (r.text) return r.text;
  if (r.low !== undefined && r.high !== undefined) return `${r.low} – ${r.high}`;
  if (r.high !== undefined) return `< ${r.high}`;
  if (r.low !== undefined) return `> ${r.low}`;
  return "";
}

/** Lab and imaging results (LOINC coded, with ranges and flags), plus orders still waiting. */
export function ResultsTab({ chart }: { chart: PatientChart }) {
  const waiting = chart.orders.filter((o) => (o.category === "laboratory" || o.category === "imaging") && o.stage !== "authorised" && o.stage !== "cancelled");

  if (chart.results.length === 0 && waiting.length === 0) {
    return (
      <Card className="shadow-soft ring-border">
        <EmptyState icon={FlaskConical} title="No results yet">
          Lab and imaging results appear here once they are signed off.
        </EmptyState>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {waiting.length > 0 && (
        <PanelCard title="Waiting for results" description="Ordered, not yet signed off">
          <ul className="divide-y border-t">
            {waiting.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                <Hourglass aria-hidden className="size-4 text-faint-foreground" />
                <span className="min-w-0 flex-1 text-sm text-foreground">{o.code.display}</span>
                <span className="text-xs text-muted-foreground">Ordered {formatDateTime(o.requestedAt)}</span>
                <StatusBadge tone={ORDER_STAGE[o.stage].tone}>{ORDER_STAGE[o.stage].label}</StatusBadge>
              </li>
            ))}
          </ul>
        </PanelCard>
      )}

      {chart.results.map(({ report, observations }) => {
        const abnormal = observations.some((o) => o.interpretation && o.interpretation !== "N");
        return (
          <PanelCard
            key={report.id}
            title={report.code.display}
            description={`${report.category === "imaging" ? "Imaging" : "Laboratory"} · ${formatDateTime(report.authorisedAt ?? report.createdAt)} · ${chart.names[report.facilityId] ?? ""}`}
          >
            <div className="flex flex-wrap items-center gap-2 px-5 pb-3 text-xs text-muted-foreground">
              <CodeChip>{report.category === "laboratory" ? `LOINC ${report.code.code}` : report.code.code}</CodeChip>
              <StatusBadge tone={report.reportStatus === "final" ? "ok" : "warn"}>{report.reportStatus === "final" ? "Final" : report.reportStatus === "amended" ? "Amended" : "Preliminary"}</StatusBadge>
              {abnormal && <StatusBadge tone="warn">Has abnormal values</StatusBadge>}
              {report.authorisedBy && <span>Signed off by {chart.names[report.authorisedBy]}</span>}
              {report.criticalCall && <StatusBadge tone="danger">Critical value phoned to {report.criticalCall.calledTo}</StatusBadge>}
              {report.imaging && <span>Accession <CodeChip>{report.imaging.accessionNumber}</CodeChip></span>}
            </div>
            {observations.length > 0 && (
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/60 hover:bg-muted/60">
                    <TableHead className="pl-5">Test</TableHead>
                    <TableHead>Result</TableHead>
                    <TableHead className="hidden sm:table-cell">Normal range</TableHead>
                    <TableHead className="pr-5">Flag</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {observations.map((o) => (
                    <TableRow key={o.id}>
                      <TableCell className="pl-5 text-sm">{o.code.display}</TableCell>
                      <TableCell className="text-sm font-semibold tabular-nums">
                        {o.valueQuantity ? `${o.valueQuantity.value} ${unitLabel(o.valueQuantity.unit)}` : o.valueString}
                      </TableCell>
                      <TableCell className="hidden text-sm text-muted-foreground sm:table-cell">
                        {rangeText(o)} {o.valueQuantity && rangeText(o) ? unitLabel(o.valueQuantity.unit) : ""}
                      </TableCell>
                      <TableCell className="pr-5">
                        <ResultFlag flag={o.interpretation} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            {report.conclusion && (
              <div className="border-t px-5 py-4">
                <p className="text-xs font-medium text-muted-foreground">Conclusion</p>
                <RichText value={report.conclusion} className="mt-0.5 text-sm text-foreground" />
              </div>
            )}
          </PanelCard>
        );
      })}
    </div>
  );
}
