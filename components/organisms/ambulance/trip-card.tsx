"use client";

import { MapPin } from "lucide-react";
import { PRIORITY_LABEL, TRIP_STATUS_LABEL, type TripRow } from "@/lib/data";
import { StatusBadge } from "@/components/atoms/status-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PRIORITY_TONE, statusTone } from "./trip-tone";

/** One call on the board: how urgent, where, who, and how long ago. */
export function TripCard({ row, onOpen }: { row: TripRow; onOpen: () => void }) {
  const t = row.trip;
  const live = !["handed-over", "no-transport", "cancelled"].includes(t.tripStatus);
  return (
    <Card className="gap-2 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone={PRIORITY_TONE[t.priority]}>{PRIORITY_LABEL[t.priority]}</StatusBadge>
        <StatusBadge tone={statusTone(t.tripStatus)} dot={false}>
          {TRIP_STATUS_LABEL[t.tripStatus]}
        </StatusBadge>
        <span className="ml-auto font-mono text-xs text-muted-foreground">{t.reference}</span>
      </div>
      <p className="text-sm font-semibold text-foreground">{t.complaint}</p>
      <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
        <MapPin aria-hidden className="mt-0.5 size-4 shrink-0" />
        <span>
          {t.address}
          {t.landmark && ` (${t.landmark})`}
        </span>
      </p>
      <p className="text-xs text-muted-foreground">
        {row.patientName ?? row.casualtyText}
        {row.ambulance && ` · ${row.ambulance.callSign} (${row.ambulance.type})`}
        {row.crew.length > 0 && ` · ${row.crew.map((c) => c.name).join(", ")}`}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <p className="text-xs text-muted-foreground">
          {live ? `Call ${row.minutesSinceCall} min ago` : row.trip.outcomeReason ?? "Handed over to the emergency team"}
          {row.responseMinutes !== undefined && ` · at the scene in ${row.responseMinutes} min`}
        </p>
        <Button variant="outline" size="sm" onClick={onOpen} aria-label={`Open ${t.reference}`}>
          Open
        </Button>
      </div>
    </Card>
  );
}
