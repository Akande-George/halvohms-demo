"use client";

import { getFacilityComparison } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import { formatNairaWhole } from "@/lib/utils/money";
import { CodeChip } from "@/components/atoms/code-chip";
import { ErrorState } from "@/components/molecules/error-state";
import { PanelCard } from "@/components/molecules/panel-card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const COLUMNS = ["Facility", "Patients", "Visits (30 days)", "Admitted", "Occupancy", "Collected (30 days)", "Owed by patients", "With HMOs"];

/** Group roll-up: one row per facility, for the group view of the dashboard. */
export function ComparisonTable() {
  const { data, error } = useData(() => getFacilityComparison());
  return (
    <PanelCard title="Facilities side by side" description="Last 30 days, and right now" className="lg:col-span-2">
      {error ? (
        <div className="p-4">
          <ErrorState error={error} />
        </div>
      ) : (
        <Table>
          <TableHeader className="bg-muted">
            <TableRow>
              {COLUMNS.map((h) => (
                <TableHead key={h} className="px-4 text-xs text-muted-foreground">
                  {h}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {data?.map((r) => (
              <TableRow key={r.facilityId}>
                <TableHead scope="row" className="px-4 font-medium text-foreground">
                  {r.name} <CodeChip>{r.code}</CodeChip>
                </TableHead>
                <TableCell className="px-4">{r.patients}</TableCell>
                <TableCell className="px-4">{r.visits30Days}</TableCell>
                <TableCell className="px-4">{r.admitted}</TableCell>
                <TableCell className="px-4">{r.occupancyPercent}%</TableCell>
                <TableCell className="px-4">{formatNairaWhole(r.revenue30DaysKobo)}</TableCell>
                <TableCell className="px-4">{formatNairaWhole(r.outstandingKobo)}</TableCell>
                <TableCell className="px-4">{formatNairaWhole(r.claimsAwaitingKobo)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </PanelCard>
  );
}
