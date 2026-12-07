"use client";

import { useState } from "react";
import { BadgeAlert, CalendarOff, Clock, Users } from "lucide-react";
import { getFacility, getHrDesk } from "@/lib/data";
import { useData, useSession } from "@/lib/hooks/use-data";
import { ErrorState } from "@/components/molecules/error-state";
import { PageHeader } from "@/components/molecules/page-header";
import { StatTile } from "@/components/molecules/stat-tile";
import { BOARD_TAB, TabCount } from "@/components/molecules/tab-count";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AttendancePanel } from "./attendance-panel";
import { LeavePanel } from "./leave-panel";
import { LicencesPanel } from "./licences-panel";
import { StaffPanel } from "./staff-panel";

const TABS = ["staff", "licences", "leave", "attendance"] as const;

/** The Staff and HR page: directory, licence alerts, leave requests and attendance. */
export function HrDesk({ initialTab }: { initialTab?: string }) {
  const { session } = useSession();
  const scope = session?.activeFacility ?? "all";
  const { data, error } = useData(() => getHrDesk(scope), [scope]);
  const [actionError, setActionError] = useState<Error | null>(null);

  if (error) return <ErrorState error={error} />;
  if (!data) {
    return (
      <>
        <PageHeader title="Staff and HR" description="Staff records, licences, leave and attendance." />
        <HrSkeleton />
      </>
    );
  }

  const { totals, can } = data;
  const where = scope !== "all" ? getFacility(scope).name : "all your facilities";
  const start = (TABS as readonly string[]).includes(initialTab ?? "") ? initialTab! : "staff";
  const licenceAlerts = totals.licencesExpired + totals.licencesExpiring;

  return (
    <>
      <PageHeader title="Staff and HR" description={`Staff records, practising licences, leave and attendance at ${where}.`} />
      <div className="space-y-5">
        {actionError && <ErrorState error={actionError} />}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatTile icon={Users} tone="brand" label="Staff" value={String(totals.staff)} hint={`${totals.onLeaveToday} on leave today`} />
          <StatTile icon={BadgeAlert} tone="danger" label="Licences to renew" value={String(licenceAlerts)} hint={totals.licencesExpired ? `${totals.licencesExpired} expired or missing` : "None expired"} index={1} />
          <StatTile icon={CalendarOff} tone="warn" label="Leave waiting" value={String(totals.pendingLeave)} hint="To approve or reject" index={2} />
          <StatTile icon={Clock} tone="info" label="At work today" value={String(totals.inToday)} hint={`${totals.lateToday} late, ${totals.absentToday} absent`} index={3} />
        </div>

        <Tabs defaultValue={start} className="gap-4" onValueChange={() => setActionError(null)}>
          <div className="scroll-quiet -m-1 overflow-x-auto overflow-y-hidden p-1">
            <TabsList className="h-11 rounded-xl bg-card p-1 shadow-soft ring-1 ring-border">
              <TabsTrigger value="staff" className={BOARD_TAB}>
                Staff <TabCount n={totals.staff} />
              </TabsTrigger>
              <TabsTrigger value="licences" className={BOARD_TAB}>
                Licences {licenceAlerts > 0 && <TabCount n={licenceAlerts} />}
              </TabsTrigger>
              <TabsTrigger value="leave" className={BOARD_TAB}>
                Leave {totals.pendingLeave > 0 && <TabCount n={totals.pendingLeave} />}
              </TabsTrigger>
              <TabsTrigger value="attendance" className={BOARD_TAB}>
                Attendance
              </TabsTrigger>
            </TabsList>
          </div>
          <TabsContent value="staff">
            <StaffPanel rows={data.staff} />
          </TabsContent>
          <TabsContent value="licences">
            <LicencesPanel rows={data.staff} canRenew={can.editStaff} />
          </TabsContent>
          <TabsContent value="leave">
            <LeavePanel rows={data.leave} canDecide={can.decideLeave} onError={setActionError} />
          </TabsContent>
          <TabsContent value="attendance">
            <AttendancePanel scope={scope} canCorrect={can.correctAttendance} />
          </TabsContent>
        </Tabs>
      </div>
    </>
  );
}

export function HrSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading staff and HR">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[104px] rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-11 w-[28rem] max-w-full rounded-xl" />
      <Skeleton className="h-96 rounded-2xl" />
    </div>
  );
}
