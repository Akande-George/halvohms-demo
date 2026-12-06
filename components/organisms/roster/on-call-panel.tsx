"use client";

import { useState } from "react";
import { PhoneCall, Plus, TriangleAlert } from "lucide-react";
import { getOnCallWeek, removeOnCall } from "@/lib/data";
import type { FacilityScope } from "@/lib/types";
import { useData } from "@/lib/hooks/use-data";
import { formatDayShort, lagosDate } from "@/lib/utils/time";
import { cn } from "@/lib/utils/cn";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { OnCallDialog, type OnCallDraft } from "./on-call-dialog";

/** Who is on call each night this week, with gaps to fill. */
export function OnCallPanel({ scope, monday, onError }: { scope: FacilityScope; monday: string; onError: (e: Error | null) => void }) {
  const { data, error } = useData(() => getOnCallWeek(scope, monday), [scope, monday]);
  const [draft, setDraft] = useState<OnCallDraft | null>(null);
  const today = lagosDate();

  if (error) return <ErrorState error={error} />;
  if (!data) {
    return (
      <div className="space-y-2" aria-busy="true" aria-label="Loading on-call">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-16 rounded-xl" />
        ))}
      </div>
    );
  }
  if (data.nights.length === 0) {
    return (
      <Card className="py-0 shadow-soft ring-border">
        <EmptyState icon={PhoneCall} title="No facilities in view" />
      </Card>
    );
  }
  const showFacility = new Set(data.nights.map((n) => n.facilityId)).size > 1;

  return (
    <>
      <Card className="gap-0 py-0 shadow-soft ring-border">
        <ul className="divide-y">
          {data.nights.map((n) => {
            const past = n.date < today;
            return (
              <li key={`${n.date}-${n.facilityId}`} className={cn("flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3", past && "bg-muted/30", n.gap && !past && "bg-warning-tint/60")}>
                <div className="w-32 shrink-0">
                  <p className={cn("text-sm font-medium", n.date === today && "text-primary")}>
                    {formatDayShort(n.date)}
                    {n.date === today && " (tonight)"}
                  </p>
                  {showFacility && <p className="text-xs text-muted-foreground">{n.facilityName}</p>}
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  {n.gap ? (
                    <p className={cn("flex items-center gap-1.5 text-sm", past ? "text-muted-foreground" : "font-medium text-warning-foreground")}>
                      {!past && <TriangleAlert aria-hidden className="size-4" />}
                      Nobody on call
                    </p>
                  ) : (
                    n.slots.map((s) => (
                      <div key={s.slot.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                        <PhoneCall aria-hidden className="size-4 text-primary" />
                        <span className="font-medium">{s.name}</span>
                        <span className="text-muted-foreground">
                          {s.slot.specialty} · {s.cover}
                        </span>
                        {s.canRemove && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="ml-auto h-7 text-muted-foreground"
                            onClick={() => {
                              try {
                                removeOnCall(s.slot.id);
                                onError(null);
                              } catch (e) {
                                onError(e as Error);
                              }
                            }}
                            aria-label={`Take ${s.name} off call on ${formatDayShort(n.date)}`}
                          >
                            Remove
                          </Button>
                        )}
                      </div>
                    ))
                  )}
                </div>
                {data.can.edit && !past && (
                  <Button size="sm" variant="outline" onClick={() => setDraft({ date: n.date, facilityId: n.facilityId, facilityName: n.facilityName })} aria-label={`Add on-call for ${formatDayShort(n.date)}${showFacility ? ` at ${n.facilityName}` : ""}`}>
                    <Plus aria-hidden /> Add
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      </Card>
      <OnCallDialog draft={draft} week={data} onClose={() => setDraft(null)} />
    </>
  );
}
