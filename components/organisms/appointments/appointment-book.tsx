"use client";

import Link from "next/link";
import { useState } from "react";
import { CalendarPlus, CalendarX2, ChevronLeft, ChevronRight, ListOrdered } from "lucide-react";
import { checkIn, getAppointmentBook, getFacility, getReferralInbox, markNoShow, type AppointmentRow, type ReferralRow } from "@/lib/data";
import { useData, useSession } from "@/lib/hooks/use-data";
import { can } from "@/lib/permissions";
import type { AppointmentStatus } from "@/lib/types";
import { richTextToPlain } from "@/lib/utils/rich-text"; // the referral reason becomes a one-line booking reason
import { formatDate, formatTime, lagosDate, nowIso } from "@/lib/utils/time";
import { CodeChip } from "@/components/atoms/code-chip";
import { StatusBadge, type Tone } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { PageHeader } from "@/components/molecules/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { BookDialog, type BookingPreset } from "./book-dialog";
import { CancelDialog } from "./cancel-dialog";
import { ReferralInbox } from "./referral-inbox";

const STATUS: Record<AppointmentStatus, { label: string; tone: Tone }> = {
  booked: { label: "Booked", tone: "brand" },
  arrived: { label: "Arrived", tone: "info" },
  "checked-in": { label: "Checked in", tone: "info" },
  fulfilled: { label: "Seen", tone: "ok" },
  cancelled: { label: "Cancelled", tone: "neutral" },
  noshow: { label: "Did not attend", tone: "warn" },
};

/** "2026-12-06" plus or minus whole days. */
function shiftDate(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * The appointment book for one day: book, check in (sends the patient to the
 * queue), cancel or mark as did not attend. Referrals from other facilities
 * wait at the top until they are booked.
 */
export function AppointmentBook() {
  const { user, session } = useSession();
  const scope = session?.activeFacility ?? "all";
  const today = lagosDate();
  const [date, setDate] = useState(today);
  const [mineOnly, setMineOnly] = useState(false);
  const { data: rows, error } = useData(() => getAppointmentBook({ date, scope, practitionerId: mineOnly && user ? user.id : undefined }), [date, scope, mineOnly, user?.id]);
  const { data: referrals = [] } = useData(() => getReferralInbox(scope), [scope]);
  const [booking, setBooking] = useState<{ preset?: BookingPreset } | null>(null);
  const [cancelling, setCancelling] = useState<AppointmentRow | null>(null);
  const [actionError, setActionError] = useState<Error | null>(null);
  if (!user) return null;

  const oneFacility = scope !== "all";
  const canBook = oneFacility && can(user, "appointments", "create");
  const canChange = can(user, "appointments", "update");
  const canCheckIn = can(user, "queue", "create");
  const isClinician = user.role === "doctor" || user.role === "specialist";
  const now = nowIso();

  const run = (action: () => unknown) => {
    try {
      setActionError(null);
      action();
    } catch (e) {
      setActionError(e as Error);
    }
  };

  const bookReferral = (row: ReferralRow) =>
    setBooking({ preset: { patient: { id: row.patient.id, name: row.patient.name }, reason: `Referral from ${row.fromFacility}: ${richTextToPlain(row.referral.clinicalNote).replace(/\s+/g, " ")}`.slice(0, 200), referralId: row.referral.id } });

  const counts = (rows ?? []).reduce<Record<string, number>>((acc, r) => ({ ...acc, [r.appointment.appointmentStatus]: (acc[r.appointment.appointmentStatus] ?? 0) + 1 }), {});

  return (
    <>
      <PageHeader
        title="Appointments"
        description={oneFacility ? `Bookings at ${getFacility(scope).name}. Checking a patient in sends them to the queue.` : "Bookings at all your facilities. Choose one facility to book."}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/queue">
                <ListOrdered aria-hidden /> Today&apos;s queue
              </Link>
            </Button>
            {canBook && (
              <Button onClick={() => setBooking({})}>
                <CalendarPlus aria-hidden /> Book appointment
              </Button>
            )}
          </>
        }
      />

      <ReferralInbox rows={referrals} canBook={canBook} onBook={bookReferral} />

      {/* Day picker */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button variant="outline" size="icon" aria-label="Previous day" onClick={() => setDate(shiftDate(date, -1))}>
          <ChevronLeft aria-hidden />
        </Button>
        <Input type="date" aria-label="Day" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="w-44" />
        <Button variant="outline" size="icon" aria-label="Next day" onClick={() => setDate(shiftDate(date, 1))}>
          <ChevronRight aria-hidden />
        </Button>
        {date !== today && (
          <Button variant="ghost" onClick={() => setDate(today)}>
            Today
          </Button>
        )}
        <span className="text-sm font-medium text-foreground">{date === today ? "Today" : formatDate(`${date}T12:00:00Z`)}</span>
        <span className="ml-auto flex flex-wrap gap-1.5">
          {(Object.keys(STATUS) as AppointmentStatus[])
            .filter((s) => counts[s])
            .map((s) => (
              <StatusBadge key={s} tone={STATUS[s].tone}>
                {counts[s]} {STATUS[s].label.toLowerCase()}
              </StatusBadge>
            ))}
        </span>
      </div>
      {isClinician && (
        <div className="mb-4 flex items-center gap-2">
          <Switch id="mine-only" checked={mineOnly} onCheckedChange={setMineOnly} />
          <Label htmlFor="mine-only">Only my appointments</Label>
        </div>
      )}
      {actionError && (
        <div className="mb-4">
          <ErrorState error={actionError} />
        </div>
      )}

      {error ? (
        <ErrorState error={error} />
      ) : !rows ? (
        <div className="h-72 animate-pulse rounded-xl bg-muted" aria-busy="true" aria-label="Loading appointments" />
      ) : rows.length === 0 ? (
        <Card className="shadow-soft ring-border">
          <EmptyState icon={CalendarX2} title="No appointments on this day">
            {canBook ? "Use Book appointment to add one." : "Bookings made by the front desk appear here."}
          </EmptyState>
        </Card>
      ) : (
        <Card className="shadow-soft overflow-hidden py-0 ring-border">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/60 hover:bg-muted/60">
                <TableHead className="w-20 pl-5">Time</TableHead>
                <TableHead>Patient</TableHead>
                <TableHead className="hidden lg:table-cell">Doctor</TableHead>
                <TableHead className="hidden md:table-cell">Reason</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="pr-5 text-right">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => {
                const a = row.appointment;
                const booked = a.appointmentStatus === "booked";
                return (
                  <TableRow key={a.id}>
                    <TableCell className="pl-5 font-medium tabular-nums">{formatTime(a.start)}</TableCell>
                    <TableCell>
                      <Link href={`/patients/${row.patient.id}`} className="font-semibold hover:text-primary">
                        {row.patient.name}
                      </Link>
                      <span className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                        {row.patient.mrn && <CodeChip>{row.patient.mrn}</CodeChip>}
                        <span className="lg:hidden">{row.doctorName}</span>
                      </span>
                    </TableCell>
                    <TableCell className="hidden text-sm lg:table-cell">
                      {row.doctorName}
                      <span className="block text-xs text-muted-foreground">{row.departmentName}</span>
                    </TableCell>
                    <TableCell className="hidden max-w-64 truncate text-sm text-muted-foreground md:table-cell">{a.reason}</TableCell>
                    <TableCell>
                      <StatusBadge tone={STATUS[a.appointmentStatus].tone}>
                        {STATUS[a.appointmentStatus].label}
                        {a.queueNumber ? ` · no. ${a.queueNumber}` : ""}
                      </StatusBadge>
                    </TableCell>
                    <TableCell className="pr-5">
                      <div className="flex justify-end gap-1.5">
                        {booked && date === today && canCheckIn && (
                          <Button size="sm" onClick={() => run(() => checkIn(a.id))}>
                            Check in
                          </Button>
                        )}
                        {booked && canChange && a.start < now && (
                          <Button size="sm" variant="outline" onClick={() => run(() => markNoShow(a.id))}>
                            Did not attend
                          </Button>
                        )}
                        {booked && canChange && (
                          <Button size="sm" variant="ghost" onClick={() => setCancelling(row)}>
                            Cancel
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      )}

      {/* Mounted fresh each time so the form starts empty (or pre-filled for a referral) */}
      {booking && canBook && <BookDialog open date={date < today ? today : date} preset={booking.preset} onClose={() => setBooking(null)} />}
      <CancelDialog row={cancelling} onClose={() => setCancelling(null)} />
    </>
  );
}
