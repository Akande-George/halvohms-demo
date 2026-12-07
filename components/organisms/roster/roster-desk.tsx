"use client";

import { useState } from "react";
import { CalendarCheck, CalendarRange, ChevronLeft, ChevronRight, OctagonX, PhoneOff, Repeat } from "lucide-react";
import { getFacility, getRosterWeek, getSwapBoard } from "@/lib/data";
import { useData, useSession } from "@/lib/hooks/use-data";
import { addDays, formatDate, lagosDate, mondayOf } from "@/lib/utils/time";
import { ErrorState } from "@/components/molecules/error-state";
import { PageHeader } from "@/components/molecules/page-header";
import { StatTile } from "@/components/molecules/stat-tile";
import { BOARD_TAB, TabCount } from "@/components/molecules/tab-count";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ConflictsPanel } from "./conflicts-panel";
import { MyShiftsPanel } from "./my-shifts-panel";
import { OnCallPanel } from "./on-call-panel";
import { SwapsPanel } from "./swaps-panel";
import { WeekGrid } from "./week-grid";

const TABS = ["week", "on-call", "swaps", "mine"] as const;

/**
 * The roster page. Roster managers (HR, facility admins) build the week and
 * decide swaps; everyone else sees the roster, their own shifts and swaps.
 */
export function RosterDesk({ initialTab }: { initialTab?: string }) {
  const { session, user } = useSession();
  const scope = session?.activeFacility ?? "all";
  const thisWeek = mondayOf(lagosDate());
  const [monday, setMonday] = useState(thisWeek);
  const { data: week, error } = useData(() => getRosterWeek(scope, monday), [scope, monday]);
  const { data: swaps } = useData(() => getSwapBoard(scope), [scope]);
  const [actionError, setActionError] = useState<Error | null>(null);

  if (error) return <ErrorState error={error} />;
  if (!week || !swaps) {
    return (
      <>
        <PageHeader title="Roster and on-call" description="Weekly shifts, on-call cover and swap requests." />
        <RosterSkeleton />
      </>
    );
  }

  const editor = week.can.edit;
  const where = scope !== "all" ? getFacility(scope).name : "all your facilities";
  const swapsForMe = swaps.filter((r) => r.can.respond || r.can.decide).length;
  const fallback = editor ? "week" : "mine";
  const start = (TABS as readonly string[]).includes(initialTab ?? "") ? initialTab! : fallback;
  const myShifts = week.rows.find((r) => r.practitioner.id === user?.id)?.shiftCount ?? 0;
  // Gaps are only counted from tonight, so past weeks always show 0
  const gapHint = monday < thisWeek ? "A past week" : monday === thisWeek ? "From tonight to Sunday" : "Monday to Sunday";

  return (
    <>
      <PageHeader
        title="Roster and on-call"
        description={editor ? `Build the week, cover every night and decide swaps at ${where}.` : `The roster at ${where}, your shifts and your swap requests.`}
        actions={
          <div className="flex items-center gap-1 rounded-xl bg-card p-1 shadow-soft ring-1 ring-border">
            <Button variant="ghost" size="icon" onClick={() => setMonday(addDays(monday, -7))} aria-label="Previous week">
              <ChevronLeft aria-hidden />
            </Button>
            <span className="min-w-44 px-1 text-center text-sm font-medium" aria-live="polite">
              {formatDate(monday)} to {formatDate(addDays(monday, 6))}
            </span>
            <Button variant="ghost" size="icon" onClick={() => setMonday(addDays(monday, 7))} aria-label="Next week">
              <ChevronRight aria-hidden />
            </Button>
            {monday !== thisWeek && (
              <Button variant="ghost" size="sm" onClick={() => setMonday(thisWeek)}>
                This week
              </Button>
            )}
          </div>
        }
      />
      <div className="space-y-5">
        {actionError && <ErrorState error={actionError} />}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatTile icon={CalendarRange} tone="brand" label="Shifts this week" value={String(week.totals.shifts)} hint={`${week.rows.filter((r) => r.shiftCount > 0).length} people rostered`} />
          {editor ? (
            <StatTile icon={OctagonX} tone="danger" label="Conflicts to fix" value={String(week.totals.blocks)} hint={`${week.totals.warnings} warning${week.totals.warnings === 1 ? "" : "s"}`} index={1} />
          ) : (
            <StatTile icon={CalendarCheck} tone="ok" label="My shifts this week" value={String(myShifts)} hint="See them under My shifts" index={1} />
          )}
          <StatTile icon={PhoneOff} tone="warn" label="Nights without on-call" value={String(week.totals.onCallGaps)} hint={gapHint} index={2} />
          <StatTile icon={Repeat} tone="info" label={editor ? "Swaps to decide" : "Swaps for you"} value={String(swapsForMe)} hint={editor ? "Agreed by both staff" : "Waiting for your answer"} index={3} />
        </div>

        <Tabs defaultValue={start} className="gap-4" onValueChange={() => setActionError(null)}>
          <div className="scroll-quiet -m-1 overflow-x-auto overflow-y-hidden p-1">
            <TabsList className="h-11 rounded-xl bg-card p-1 shadow-soft ring-1 ring-border">
              <TabsTrigger value="week" className={BOARD_TAB}>
                Weekly roster {week.totals.blocks > 0 && <TabCount n={week.totals.blocks} />}
              </TabsTrigger>
              <TabsTrigger value="on-call" className={BOARD_TAB}>
                On-call {week.totals.onCallGaps > 0 && <TabCount n={week.totals.onCallGaps} />}
              </TabsTrigger>
              <TabsTrigger value="swaps" className={BOARD_TAB}>
                Swaps {swapsForMe > 0 && <TabCount n={swapsForMe} />}
              </TabsTrigger>
              <TabsTrigger value="mine" className={BOARD_TAB}>
                My shifts
              </TabsTrigger>
            </TabsList>
          </div>
          <TabsContent value="week" className="space-y-5">
            <WeekGrid week={week} />
            <ConflictsPanel conflicts={week.conflicts} />
          </TabsContent>
          <TabsContent value="on-call">
            <OnCallPanel scope={scope} monday={monday} onError={setActionError} />
          </TabsContent>
          <TabsContent value="swaps">
            <SwapsPanel rows={swaps} onError={setActionError} />
          </TabsContent>
          <TabsContent value="mine">
            <MyShiftsPanel />
          </TabsContent>
        </Tabs>
      </div>
    </>
  );
}

export function RosterSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading the roster">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[104px] rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-11 w-[30rem] max-w-full rounded-xl" />
      <Skeleton className="h-96 rounded-2xl" />
    </div>
  );
}
