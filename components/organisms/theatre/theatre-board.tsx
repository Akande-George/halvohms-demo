"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { CalendarClock, CheckCheck, ChevronLeft, ChevronRight, ClipboardCheck, Plus, Scissors, Stethoscope, TriangleAlert } from "lucide-react";
import { getFacility, getTheatreDesk } from "@/lib/data";
import { useData, useSession } from "@/lib/hooks/use-data";
import { addDays, formatDate, formatTime, lagosDate } from "@/lib/utils/time";
import { cn } from "@/lib/utils/cn";
import { CodeChip } from "@/components/atoms/code-chip";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { PageHeader } from "@/components/molecules/page-header";
import { StatTile } from "@/components/molecules/stat-tile";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { BookTheatreDialog } from "./book-dialog";
import { OperationDialog } from "./operation-dialog";
import { STATUS } from "./status";

/** One day in theatre: every operation by theatre, with its team and checklist progress. */
export function TheatreBoard() {
  const { session } = useSession();
  const scope = session?.activeFacility ?? "all";
  const today = lagosDate();
  // Links can open a day directly, e.g. /theatre?date=2026-12-08 from the co-sign list
  const linked = useSearchParams().get("date");
  const [date, setDate] = useState(linked && /^\d{4}-\d{2}-\d{2}$/.test(linked) ? linked : today);
  const { data: desk, error } = useData(() => getTheatreDesk(scope, date), [scope, date]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [booking, setBooking] = useState(false);

  if (error) return <ErrorState error={error} />;
  const where = scope === "all" ? "all your facilities" : getFacility(scope).name;
  const header = (
    <PageHeader
      title="Theatre"
      description={`Operations at ${where}. Tick the pre-op checklist before the patient goes in.`}
      actions={
        desk?.can.book && (
          <Button onClick={() => setBooking(true)} disabled={scope === "all"} title={scope === "all" ? "Choose one facility in the switcher to book" : undefined}>
            <Plus aria-hidden /> Book an operation
          </Button>
        )
      }
    />
  );
  const dayPicker = (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <Button variant="outline" size="icon" aria-label="Previous day" onClick={() => setDate(addDays(date, -1))}>
        <ChevronLeft aria-hidden />
      </Button>
      <p className="min-w-44 text-center font-medium" aria-live="polite">
        {date === today ? "Today" : date === addDays(today, 1) ? "Tomorrow" : date === addDays(today, -1) ? "Yesterday" : ""} {formatDate(date)}
      </p>
      <Button variant="outline" size="icon" aria-label="Next day" onClick={() => setDate(addDays(date, 1))}>
        <ChevronRight aria-hidden />
      </Button>
      {date !== today && (
        <Button variant="ghost" size="sm" onClick={() => setDate(today)}>
          Back to today
        </Button>
      )}
      {scope === "all" && desk?.can.book && <span className="text-sm text-muted-foreground">To book, choose one facility in the switcher.</span>}
    </div>
  );
  if (!desk) {
    return (
      <>
        {header}
        <div className="space-y-4" aria-busy="true" aria-label="Loading the theatre list">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-[104px] rounded-xl" />
            ))}
          </div>
          <Skeleton className="h-64 rounded-2xl" />
        </div>
      </>
    );
  }

  const live = desk.rows.filter((r) => r.booking.bookingStatus !== "cancelled");
  const notReady = live.filter((r) => r.booking.bookingStatus === "scheduled" && r.preDone < r.booking.preOpChecklist.length).length;
  const theatres = [...new Set([...desk.theatres, ...desk.rows.map((r) => r.booking.theatreName)])];
  const open = desk.rows.find((r) => r.booking.id === openId) ?? null;

  return (
    <>
      {header}
      {dayPicker}
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatTile icon={Scissors} tone="brand" label="Operations" value={String(live.length)} hint={desk.rows.length > live.length ? `${desk.rows.length - live.length} cancelled` : "On the list"} />
          <StatTile icon={Stethoscope} tone="warn" label="In theatre now" value={String(live.filter((r) => r.booking.bookingStatus === "in-theatre").length)} hint="Started, not yet closed" index={1} />
          <StatTile icon={ClipboardCheck} tone={notReady ? "danger" : "ok"} label="Pre-op not complete" value={String(notReady)} hint={notReady ? "Cannot start yet" : "All ready"} index={2} />
          <StatTile icon={CheckCheck} tone="ok" label="Completed" value={String(live.filter((r) => r.booking.bookingStatus === "completed").length)} hint="Fee sent to billing" index={3} />
        </div>

        {desk.rows.length === 0 ? (
          <Card className="py-0 shadow-soft ring-border">
            <EmptyState icon={CalendarClock} title="No operations on this day" />
          </Card>
        ) : (
          theatres.map((theatre) => {
            const rows = desk.rows.filter((r) => r.booking.theatreName === theatre);
            if (rows.length === 0) return null;
            return (
              <Card key={theatre} className="gap-0 py-0 shadow-soft ring-border">
                <h2 className="border-b px-5 py-3 text-base font-semibold">{theatre}</h2>
                <ul className="divide-y">
                  {rows.map((r) => {
                    const b = r.booking;
                    const surgeon = r.team.find((t) => t.role === "surgeon");
                    return (
                      <li key={b.id} className={cn("flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center", b.bookingStatus === "cancelled" && "opacity-60")}>
                        <div className="w-28 shrink-0 font-mono text-sm tabular-nums">
                          {formatTime(b.scheduledStart)}–{formatTime(r.end)}
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold">{r.procedure.name}</span>
                            <CodeChip>
                              {r.procedure.system} {r.procedure.code}
                            </CodeChip>
                            <StatusBadge tone={STATUS[b.bookingStatus].tone}>{STATUS[b.bookingStatus].label}</StatusBadge>
                          </p>
                          <p className="text-sm text-muted-foreground">
                            <span className="font-medium text-foreground">{r.patient.name}</span>, {r.patient.age} y · Surgeon {surgeon?.name ?? "not set"} · {r.team.length} in team
                            {scope === "all" && ` · ${r.facilityName}`}
                          </p>
                          <p className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                            <span className={cn(r.preDone < b.preOpChecklist.length && b.bookingStatus === "scheduled" && "font-medium text-warning-foreground")}>
                              Pre-op {r.preDone}/{b.preOpChecklist.length}
                            </span>
                            {b.bookingStatus !== "scheduled" && (
                              <span>
                                Post-op {r.postDone}/{b.postOpChecklist.length}
                              </span>
                            )}
                            {b.cosign?.status === "pending" && (
                              <span className="inline-flex items-center gap-1 font-medium text-warning-foreground">
                                <TriangleAlert aria-hidden className="size-3.5" /> Awaiting co-signature
                              </span>
                            )}
                            {r.clashes.length > 0 && (
                              <span className="inline-flex items-center gap-1 font-medium text-warning-foreground">
                                <TriangleAlert aria-hidden className="size-3.5" /> Team clash
                              </span>
                            )}
                          </p>
                        </div>
                        <Button size="sm" variant="outline" onClick={() => setOpenId(b.id)} aria-label={`Open ${r.procedure.name} for ${r.patient.name}`}>
                          Open
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            );
          })
        )}
      </div>
      <OperationDialog row={open} canUpdate={desk.can.update} onClose={() => setOpenId(null)} />
      {scope !== "all" && (
        <BookTheatreDialog
          open={booking}
          facilityId={scope}
          date={date < today ? today : date}
          desk={desk}
          onClose={() => setBooking(false)}
          onBooked={(d) => {
            setBooking(false);
            setDate(d);
          }}
        />
      )}
    </>
  );
}
