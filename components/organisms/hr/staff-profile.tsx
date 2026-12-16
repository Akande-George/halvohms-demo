"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, CalendarOff, Clock } from "lucide-react";
import { getStaffProfile } from "@/lib/data";
import { REGULATOR_NAME } from "@/lib/permissions";
import { useData, useSession } from "@/lib/hooks/use-data";
import { formatDate, formatTime } from "@/lib/utils/time";
import { richTextToPlain } from "@/lib/utils/rich-text";
import { CodeChip } from "@/components/atoms/code-chip";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { InfoList } from "@/components/molecules/info-list";
import { PageHeader } from "@/components/molecules/page-header";
import { PanelCard } from "@/components/molecules/panel-card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmploymentDialog } from "./employment-dialog";
import { LeaveBalances } from "./leave-balances";
import { LicenceDialog } from "./licence-dialog";
import { StaffEditDialog } from "./staff-edit-dialog";
import { DAY_STATUS, EMPLOYMENT, LEAVE_STATUS, LEAVE_TYPE, LICENCE_STATE, licenceWhen } from "./status-labels";

/** One staff member: details, licence, leave balances and history, recent attendance. */
export function StaffProfileView({ staffId }: { staffId: string }) {
  const { user } = useSession();
  const { data, error } = useData(() => getStaffProfile(staffId), [staffId]);
  const [dialog, setDialog] = useState<"edit" | "licence" | "status" | null>(null);

  if (error) return <ErrorState error={error} />;
  if (!data) return <StaffProfileSkeleton />;

  const p = data.practitioner;
  const licence = p.licence;
  const employment = EMPLOYMENT[p.employmentStatus];
  const close = () => setDialog(null);

  return (
    <>
      <Link href="/hr" className="mb-3 inline-flex items-center gap-1.5 rounded-md text-sm font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft aria-hidden className="size-4" /> Staff and HR
      </Link>
      <PageHeader
        eyebrow={data.roleLabel}
        title={data.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <CodeChip>{p.staffNumber}</CodeChip> {p.title}
            <StatusBadge tone={employment.tone}>{employment.label}</StatusBadge>
            {p.employmentStatus === "active" && <StatusBadge tone={DAY_STATUS[data.onLeaveToday ? "on-leave" : data.today].tone}>{DAY_STATUS[data.onLeaveToday ? "on-leave" : data.today].label}</StatusBadge>}
          </span>
        }
        actions={
          data.can.edit && (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => setDialog("edit")}>
                Edit details
              </Button>
              {data.licenceState !== "none" && (
                <Button variant="outline" onClick={() => setDialog("licence")}>
                  Renew licence
                </Button>
              )}
              {p.id !== user?.id && (
                <Button variant="outline" onClick={() => setDialog("status")}>
                  Change status
                </Button>
              )}
            </div>
          )
        }
      />

      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <PanelCard title="Details">
          <div className="px-5 pb-5">
            <InfoList
              items={[
                { label: "Department", value: data.departmentName },
                { label: "Works at", value: data.facilityNames.join(", ") },
                { label: "Phone", value: p.phone },
                { label: "Work email", value: p.email },
                { label: "Started", value: formatDate(p.hireDate) },
                { label: "Two-factor sign-in", value: p.twoFactorEnabled ? "On" : "Off" },
              ]}
            />
          </div>
        </PanelCard>

        <PanelCard title="Practising licence">
          <div className="space-y-3 px-5 pb-5">
            {data.licenceState === "none" ? (
              <p className="text-sm text-muted-foreground">This role does not need a professional licence.</p>
            ) : (
              <>
                <StatusBadge tone={LICENCE_STATE[data.licenceState].tone}>{LICENCE_STATE[data.licenceState].label}</StatusBadge>
                {licence ? (
                  <InfoList
                    items={[
                      { label: "Regulator", value: `${REGULATOR_NAME[licence.regulator]} (${licence.regulator})` },
                      { label: "Number", value: <span className="font-mono">{licence.number}</span> },
                      { label: "Issued", value: formatDate(licence.issuedDate) },
                      { label: "Expires", value: `${formatDate(licence.expiryDate)} · ${licenceWhen(data.licenceDaysLeft)}` },
                    ]}
                  />
                ) : (
                  <p className="text-sm">No licence is on file. Clinical staff must not work without one.</p>
                )}
              </>
            )}
          </div>
        </PanelCard>
      </div>

      <section className="mt-5 space-y-3" aria-labelledby="bal-h">
        <h2 id="bal-h" className="text-base font-semibold tracking-tight">
          Leave left this year
        </h2>
        <LeaveBalances balances={data.balances} />
      </section>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <PanelCard title="Leave history">
          {data.leave.length === 0 ? (
            <EmptyState icon={CalendarOff} title="No leave requests yet" />
          ) : (
            <ul className="divide-y border-t">
              {data.leave.map((r) => (
                <li key={r.leave.id} className="flex flex-wrap items-start justify-between gap-2 px-5 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">
                      {LEAVE_TYPE[r.leave.leaveType]} leave, {r.days} day{r.days === 1 ? "" : "s"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatDate(r.leave.startDate)} to {formatDate(r.leave.endDate)} · {richTextToPlain(r.leave.reason)}
                    </p>
                    {r.leave.decisionNote && <p className="mt-1 text-xs text-muted-foreground">HR: {richTextToPlain(r.leave.decisionNote)}</p>}
                  </div>
                  <StatusBadge tone={LEAVE_STATUS[r.leave.leaveStatus].tone}>{LEAVE_STATUS[r.leave.leaveStatus].label}</StatusBadge>
                </li>
              ))}
            </ul>
          )}
        </PanelCard>

        <PanelCard title="Recent attendance" description="The last 14 days on record">
          {data.attendance.length === 0 ? (
            <EmptyState icon={Clock} title="No attendance on record" />
          ) : (
            <ul className="divide-y border-t">
              {data.attendance.map((a) => (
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

      <StaffEditDialog staff={p} open={dialog === "edit"} onClose={close} />
      <LicenceDialog row={dialog === "licence" ? data : null} onClose={close} />
      <EmploymentDialog staff={p} open={dialog === "status"} onClose={close} />
    </>
  );
}

export function StaffProfileSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading staff record">
      <Skeleton className="h-16 w-80 max-w-full rounded-xl" />
      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Skeleton className="h-52 rounded-2xl" />
        <Skeleton className="h-52 rounded-2xl" />
      </div>
      <Skeleton className="h-24 rounded-2xl" />
    </div>
  );
}
