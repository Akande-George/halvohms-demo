"use client";

import { useState } from "react";
import { CalendarRange, PhoneCall, Plus } from "lucide-react";
import { SHIFT_HOURS, type RosterWeek } from "@/lib/data";
import { formatDayShort, lagosDate } from "@/lib/utils/time";
import { cn } from "@/lib/utils/cn";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { EmptyState } from "@/components/molecules/empty-state";
import { SearchField } from "@/components/molecules/search-field";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { ShiftDialog, type ShiftDraft } from "./shift-dialog";
import { ShiftInfoDialog, type ShiftInfo } from "./shift-info-dialog";
import { SHIFT_STYLE } from "./status-labels";

/**
 * The weekly roster: one row per person, one column per day. Red outline =
 * a problem that should not happen (leave, expired licence); amber = a warning.
 * Editors tap an empty day to add a shift, or a shift to see or remove it.
 */
export function WeekGrid({ week }: { week: RosterWeek }) {
  const today = lagosDate();
  const [department, setDepartment] = useState("all");
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState<ShiftDraft | null>(null);
  const [info, setInfo] = useState<ShiftInfo | null>(null);
  const q = query.trim().toLowerCase();
  // Only offer departments that have people in this grid
  const usedDepartments = week.departments.filter((d) => week.rows.some((r) => r.practitioner.departmentId === d.id));
  const rows = week.rows
    .filter((r) => department === "all" || r.practitioner.departmentId === department)
    .filter((r) => !q || r.name.toLowerCase().includes(q) || r.roleLabel.toLowerCase().includes(q));
  const showFacility = new Set(week.rows.map((r) => r.facilityName)).size > 1;

  return (
    <Card className="gap-0 py-0 shadow-soft ring-border">
      <div className="flex flex-wrap items-center gap-3 px-5 py-4">
        <SearchField id="roster-search" value={query} onChange={setQuery} label="Search the roster" placeholder="Name or role" className="w-full max-w-xs" />
        <div className="w-56">
          <Label htmlFor="roster-dept" className="sr-only">
            Department
          </Label>
          <ChoiceSelect id="roster-dept" value={department} onChange={setDepartment} options={[{ value: "all", label: "Every department" }, ...usedDepartments.map((d) => ({ value: d.id, label: d.name }))]} />
        </div>
        <ul className="ml-auto flex flex-wrap items-center gap-2 text-xs text-muted-foreground" aria-label="Key">
          {(Object.keys(SHIFT_STYLE) as (keyof typeof SHIFT_STYLE)[]).map((t) => (
            <li key={t} className="flex items-center gap-1.5">
              <span className={cn("rounded border px-1.5 py-0.5 font-medium", SHIFT_STYLE[t].chip)}>{SHIFT_STYLE[t].short}</span>
              {SHIFT_HOURS[t].start}–{SHIFT_HOURS[t].end}
            </li>
          ))}
          <li className="flex items-center gap-1">
            <PhoneCall aria-hidden className="size-3.5 text-primary" /> On call
          </li>
        </ul>
      </div>

      {rows.length === 0 ? (
        <EmptyState icon={CalendarRange} title={week.rows.length === 0 ? "Nobody to roster at this facility" : "Nobody matches"} />
      ) : (
        <div className="overflow-x-auto border-t">
          <table className="w-full min-w-[720px] border-collapse text-sm">
            <caption className="sr-only">Shifts for the week starting {formatDayShort(week.monday)}</caption>
            <thead>
              <tr className="bg-muted/60">
                <th scope="col" className="sticky left-0 z-10 w-48 bg-muted px-4 py-2.5 text-left font-medium">
                  Staff
                </th>
                {week.days.map((d) => (
                  <th key={d} scope="col" className={cn("px-1.5 py-2.5 text-center text-xs font-medium whitespace-nowrap", d === today && "text-primary")}>
                    {formatDayShort(d)}
                    {d === today && <span className="block text-[10px] font-semibold tracking-wide uppercase">Today</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.practitioner.id} className="border-t">
                  <th scope="row" className="sticky left-0 z-10 bg-card px-4 py-2 text-left font-normal">
                    <span className="block truncate font-medium">{r.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {r.roleLabel} · {r.departmentName}
                      {showFacility && ` · ${r.facilityName}`}
                    </span>
                  </th>
                  {r.cells.map((cell) => {
                    const canAdd = week.can.edit && cell.date >= today && cell.shifts.length === 0 && !cell.onLeave && r.practitioner.employmentStatus === "active";
                    return (
                      <td
                        key={cell.date}
                        className={cn(
                          "h-14 px-1 py-1 text-center align-middle",
                          cell.date < today && "bg-muted/30",
                          cell.severity === "block" && "bg-destructive-tint ring-2 ring-destructive/60 ring-inset",
                          cell.severity === "warn" && "bg-warning-tint ring-2 ring-warning/60 ring-inset",
                        )}
                      >
                        <div className="flex flex-col items-center gap-1">
                          {cell.onLeave && <span className="rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">Leave</span>}
                          {cell.shifts.map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() =>
                                setInfo({ shift: s, name: r.name, departmentName: week.departments.find((d) => d.id === s.departmentId)?.name ?? "", conflicts: week.conflicts.filter((c) => c.shiftIds.includes(s.id)) })
                              }
                              className={cn("w-full max-w-16 rounded border px-1 py-0.5 text-xs font-medium hover:brightness-95", SHIFT_STYLE[s.shiftType].chip)}
                              aria-label={`${SHIFT_HOURS[s.shiftType].label} shift, ${r.name}, ${formatDayShort(cell.date)}${cell.severity ? (cell.severity === "block" ? ", has a problem" : ", has a warning") : ""}`}
                            >
                              {SHIFT_STYLE[s.shiftType].short}
                            </button>
                          ))}
                          {cell.onCall && (
                            <span className="flex items-center gap-0.5 text-[11px] font-medium text-primary">
                              <PhoneCall aria-hidden className="size-3" />
                              <span>On call</span>
                            </span>
                          )}
                          {canAdd && (
                            <button
                              type="button"
                              onClick={() => setDraft({ practitionerId: r.practitioner.id, date: cell.date })}
                              className="grid size-7 place-items-center rounded-md border border-dashed text-faint-foreground hover:border-primary hover:text-primary focus-visible:border-primary"
                              aria-label={`Add a shift for ${r.name} on ${formatDayShort(cell.date)}`}
                            >
                              <Plus aria-hidden className="size-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ShiftDialog draft={draft} week={week} onClose={() => setDraft(null)} />
      <ShiftInfoDialog info={info} canEdit={week.can.edit} onClose={() => setInfo(null)} />
    </Card>
  );
}
