"use client";

import { useState } from "react";
import { CalendarRange, PhoneCall } from "lucide-react";
import { getMyRoster, SHIFT_HOURS, type MyShift } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import { formatDayShort, formatTime, lagosDate } from "@/lib/utils/time";
import { cn } from "@/lib/utils/cn";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { PanelCard } from "@/components/molecules/panel-card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { SwapDialog } from "./swap-dialog";
import { SHIFT_STYLE, SWAP_STATUS } from "./status-labels";

/** Your own shifts and on-call for the next three weeks, with "Ask for a swap". */
export function MyShiftsPanel() {
  const { data, error } = useData(() => getMyRoster(), []);
  const [swapping, setSwapping] = useState<MyShift | null>(null);
  const today = lagosDate();

  if (error) return <ErrorState error={error} />;
  if (!data) {
    return (
      <div className="space-y-2" aria-busy="true" aria-label="Loading your shifts">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-14 rounded-xl" />
        ))}
      </div>
    );
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
      <PanelCard title="My shifts" description="The next three weeks">
        {data.shifts.length === 0 ? (
          <EmptyState icon={CalendarRange} title="You have no shifts coming up" />
        ) : (
          <ul className="divide-y border-t">
            {data.shifts.map((m) => {
              const hours = SHIFT_HOURS[m.shift.shiftType];
              return (
                <li key={m.shift.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                  <span className={cn("w-14 rounded border px-1.5 py-0.5 text-center text-xs font-medium", SHIFT_STYLE[m.shift.shiftType].chip)}>{SHIFT_STYLE[m.shift.shiftType].short}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">
                      {formatDayShort(m.shift.date)}
                      {m.shift.date === today && <span className="text-primary"> (today)</span>}, {hours.start} to {hours.end}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {m.departmentName} · {m.facilityName}
                    </p>
                  </div>
                  {m.openSwap ? (
                    <StatusBadge tone={SWAP_STATUS[m.openSwap.swapStatus].tone}>Swap: {SWAP_STATUS[m.openSwap.swapStatus].label.toLowerCase()}</StatusBadge>
                  ) : (
                    m.canSwap && (
                      <Button size="sm" variant="outline" onClick={() => setSwapping(m)} aria-label={`Ask for a swap for ${formatDayShort(m.shift.date)} ${hours.label.toLowerCase()} shift`}>
                        Ask for a swap
                      </Button>
                    )
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </PanelCard>

      <PanelCard title="My on-call">
        {data.onCall.length === 0 ? (
          <EmptyState icon={PhoneCall} title="You are not on call in the next three weeks" />
        ) : (
          <ul className="divide-y border-t">
            {data.onCall.map(({ slot, facilityName }) => (
              <li key={slot.id} className="flex items-start gap-3 px-5 py-3 text-sm">
                <PhoneCall aria-hidden className="mt-0.5 size-4 text-primary" />
                <div>
                  <p className="font-medium">
                    {formatDayShort(lagosDate(slot.start))}, {formatTime(slot.start)} to {formatTime(slot.end)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {slot.specialty} · {facilityName}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </PanelCard>
      <SwapDialog mine={swapping} onClose={() => setSwapping(null)} />
    </div>
  );
}
