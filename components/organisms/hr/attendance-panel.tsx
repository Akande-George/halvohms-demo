"use client";

import { useState } from "react";
import { Clock } from "lucide-react";
import { getAttendanceBoard, type AttendanceRow, type DayStatus } from "@/lib/data";
import type { FacilityScope } from "@/lib/types";
import { useData, useSession } from "@/lib/hooks/use-data";
import { formatTime, lagosDate } from "@/lib/utils/time";
import { richTextToPlain } from "@/lib/utils/rich-text";
import { cn } from "@/lib/utils/cn";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { SearchField } from "@/components/molecules/search-field";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AttendanceDialog } from "./attendance-dialog";
import { DAY_STATUS } from "./status-labels";

// Problems first, so HR sees who is missing straight away
const ORDER: DayStatus[] = ["absent", "late", "not-in", "on-leave", "present"];

/**
 * Who was at work on a day: clock-in and clock-out times, late arrivals,
 * absences and leave. HR can correct a day (for example a forgotten clock-in).
 */
export function AttendancePanel({ scope, canCorrect }: { scope: FacilityScope; canCorrect: boolean }) {
  const { user } = useSession();
  const today = lagosDate();
  const [date, setDate] = useState(today);
  const [status, setStatus] = useState<DayStatus | "all">("all");
  const [query, setQuery] = useState("");
  const [correcting, setCorrecting] = useState<AttendanceRow | null>(null);
  const { data, error } = useData(() => getAttendanceBoard(scope, date), [scope, date]);

  const q = query.trim().toLowerCase();
  const rows = (data ?? [])
    .filter((r) => status === "all" || r.status === status)
    .filter((r) => !q || r.name.toLowerCase().includes(q) || r.departmentName.toLowerCase().includes(q))
    .sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));
  const count = (s: DayStatus) => (data ?? []).filter((r) => r.status === s).length;
  // "Not clocked in" only makes sense for today
  const statuses = ORDER.filter((s) => s !== "not-in" || date === today);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="att-date">Day</Label>
          <Input id="att-date" type="date" max={today} className="h-10 w-44 bg-card" value={date} onChange={(e) => e.target.value && e.target.value <= today && setDate(e.target.value)} />
        </div>
        <SearchField id="att-search" value={query} onChange={setQuery} label="Search attendance" placeholder="Name or department" className="w-full max-w-xs" />
      </div>
      <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-1.5">
        {(["all", ...statuses] as const).map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={status === s}
            onClick={() => setStatus(s)}
            className={cn("h-8 rounded-full border px-3 text-sm font-medium transition-colors", status === s ? "border-primary bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:text-foreground")}
          >
            {s === "all" ? "Everyone" : DAY_STATUS[s].label} <span className="tabular-nums opacity-80">{s === "all" ? (data?.length ?? 0) : count(s)}</span>
          </button>
        ))}
      </div>

      <Card className="py-0 shadow-soft ring-border">
        {error ? (
          <div className="p-4">
            <ErrorState error={error} />
          </div>
        ) : !data ? (
          <div className="space-y-2 p-4" aria-busy="true" aria-label="Loading attendance">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-10 rounded-lg" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <EmptyState icon={Clock} title={data.length === 0 ? "No staff to show for this day" : "Nobody matches"} />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/60 hover:bg-muted/60">
                <TableHead className="pl-5">Staff member</TableHead>
                <TableHead className="hidden md:table-cell">Department</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">In</TableHead>
                <TableHead className="text-right">Out</TableHead>
                <TableHead className="hidden lg:table-cell">Note</TableHead>
                {canCorrect && (
                  <TableHead className="pr-5">
                    <span className="sr-only">Correct</span>
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.practitioner.id}>
                  <TableCell className="pl-5 whitespace-normal">
                    <span className="font-medium">{r.name}</span>
                    <span className="block text-xs text-muted-foreground">{r.practitioner.title}</span>
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground md:table-cell">{r.departmentName}</TableCell>
                  <TableCell>
                    <StatusBadge tone={DAY_STATUS[r.status].tone}>{DAY_STATUS[r.status].label}</StatusBadge>
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums">{r.record?.clockIn ? formatTime(r.record.clockIn) : "–"}</TableCell>
                  <TableCell className="text-right font-mono tabular-nums">{r.record?.clockOut ? formatTime(r.record.clockOut) : "–"}</TableCell>
                  <TableCell className="hidden max-w-56 truncate text-sm text-muted-foreground lg:table-cell" title={richTextToPlain(r.record?.correctionNote) || undefined}>
                    {r.record?.correctionNote ? `Corrected: ${richTextToPlain(r.record.correctionNote)}` : ""}
                  </TableCell>
                  {canCorrect && (
                    <TableCell className="pr-5 text-right">
                      {r.status !== "on-leave" && r.practitioner.id !== user?.id && (
                        <Button size="sm" variant="outline" onClick={() => setCorrecting(r)} aria-label={`Correct attendance for ${r.name}`}>
                          Correct
                        </Button>
                      )}
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
      <AttendanceDialog row={correcting} date={date} onClose={() => setCorrecting(null)} />
    </div>
  );
}
