"use client";

import { useState } from "react";
import { BadgeAlert, CalendarOff, Clock, LogIn, LogOut } from "lucide-react";
import { cancelLeave, clockIn, clockOut, getMyHr } from "@/lib/data";
import { useData, useSession } from "@/lib/hooks/use-data";
import { formatDate, formatTime } from "@/lib/utils/time";
import { richTextToPlain } from "@/lib/utils/rich-text";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { PageHeader } from "@/components/molecules/page-header";
import { PanelCard } from "@/components/molecules/panel-card";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { LeaveBalances } from "./leave-balances";
import { LeaveRequestDialog } from "./leave-request-dialog";
import { DAY_STATUS, LEAVE_STATUS, LEAVE_TYPE, licenceWhen } from "./status-labels";

/** Every staff member's own page: clock in and out, leave left, and leave requests. */
export function MyLeave() {
  const { session } = useSession();
  // Clock in at the facility in view; "all" falls back to the person's main facility
  const facilityId = session?.activeFacility && session.activeFacility !== "all" ? session.activeFacility : undefined;
  const { data, error } = useData(() => getMyHr(), []);
  const [asking, setAsking] = useState(false);
  const [actionError, setActionError] = useState<Error | null>(null);

  if (error) return <ErrorState error={error} />;
  if (!data) {
    return (
      <>
        <PageHeader title="My leave and attendance" />
        <MyLeaveSkeleton />
      </>
    );
  }

  const run = (action: () => unknown) => {
    try {
      action();
      setActionError(null);
    } catch (e) {
      setActionError(e as Error);
    }
  };
  const today = data.today;
  const licenceWarning = data.licenceState === "expired" || data.licenceState === "expiring" || data.licenceState === "missing";

  return (
    <>
      <PageHeader title="My leave and attendance" description="Clock in when you arrive, see how much leave you have left, and ask for time off." actions={<Button onClick={() => setAsking(true)}>Request leave</Button>} />
      <div className="space-y-5">
        {actionError && <ErrorState error={actionError} />}
        {licenceWarning && (
          <p role="status" className="flex items-start gap-2 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
            <BadgeAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
            {data.licenceState === "missing" ? "HR has no practising licence on file for you. Bring your licence to HR." : `Your practising licence ${licenceWhen(data.licenceDaysLeft).toLowerCase()}${data.licenceExpiry ? ` (${formatDate(data.licenceExpiry)})` : ""}. Renew it and bring the new licence to HR.`}
          </p>
        )}

        <Card className="shadow-soft flex-row flex-wrap items-center justify-between gap-4 p-5 ring-border">
          <div className="flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-xl bg-accent text-primary">
              <Clock aria-hidden className="size-5" />
            </span>
            <div>
              <p className="font-semibold">Today</p>
              <p className="text-sm text-muted-foreground">
                {data.onLeaveToday
                  ? `You are on ${LEAVE_TYPE[data.onLeaveToday.leaveType].toLowerCase()} leave until ${formatDate(data.onLeaveToday.endDate)}.`
                  : !today
                    ? "You have not clocked in yet. Arriving after 08:15 counts as late."
                    : `Clocked in at ${formatTime(today.clockIn!)}${today.clockOut ? `, out at ${formatTime(today.clockOut)}` : ""}.`}
              </p>
            </div>
            {today && <StatusBadge tone={DAY_STATUS[today.attendanceStatus].tone}>{DAY_STATUS[today.attendanceStatus].label}</StatusBadge>}
          </div>
          {!data.onLeaveToday && !today && (
            <Button onClick={() => run(() => clockIn(facilityId))}>
              <LogIn aria-hidden /> Clock in
            </Button>
          )}
          {today && !today.clockOut && (
            <Button variant="outline" onClick={() => run(clockOut)}>
              <LogOut aria-hidden /> Clock out
            </Button>
          )}
        </Card>

        <section className="space-y-3" aria-labelledby="my-bal">
          <h2 id="my-bal" className="text-base font-semibold tracking-tight">
            Leave left this year
          </h2>
          <LeaveBalances balances={data.balances} />
        </section>

        <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
          <PanelCard title="My leave requests">
            {data.requests.length === 0 ? (
              <EmptyState icon={CalendarOff} title="You have not asked for leave yet" />
            ) : (
              <ul className="divide-y border-t">
                {data.requests.map((r) => (
                  <li key={r.leave.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium">
                        {LEAVE_TYPE[r.leave.leaveType]} leave, {r.days} working day{r.days === 1 ? "" : "s"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatDate(r.leave.startDate)} to {formatDate(r.leave.endDate)} · {richTextToPlain(r.leave.reason)}
                      </p>
                      {r.leave.leaveStatus === "rejected" && r.leave.decisionNote && (
                        <p className="mt-1 text-xs">
                          {r.decidedByName}: {richTextToPlain(r.leave.decisionNote)}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge tone={LEAVE_STATUS[r.leave.leaveStatus].tone}>{LEAVE_STATUS[r.leave.leaveStatus].label}</StatusBadge>
                      {r.leave.leaveStatus === "pending" && (
                        <Button size="sm" variant="ghost" onClick={() => run(() => cancelLeave(r.leave.id))}>
                          Withdraw
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </PanelCard>

          <PanelCard title="My recent attendance">
            {data.recent.length === 0 ? (
              <EmptyState icon={Clock} title="No attendance on record yet" />
            ) : (
              <ul className="divide-y border-t">
                {data.recent.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm">
                    <span>{formatDate(a.date)}</span>
                    <span className="font-mono text-xs text-muted-foreground tabular-nums">
                      {a.clockIn ? formatTime(a.clockIn) : "–"} to {a.clockOut ? formatTime(a.clockOut) : "–"}
                    </span>
                    <StatusBadge tone={DAY_STATUS[a.attendanceStatus].tone}>{DAY_STATUS[a.attendanceStatus].label}</StatusBadge>
                  </li>
                ))}
              </ul>
            )}
          </PanelCard>
        </div>
      </div>
      <LeaveRequestDialog open={asking} balances={data.balances} facilityId={facilityId} onClose={() => setAsking(false)} />
    </>
  );
}

export function MyLeaveSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading your leave and attendance">
      <Skeleton className="h-20 rounded-2xl" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-20 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-64 rounded-2xl" />
    </div>
  );
}
