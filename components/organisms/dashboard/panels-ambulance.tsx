"use client";

/** Dashboard list for the ambulance service: calls on the road now, most urgent first. */
import type { FacilityScope } from "@/lib/types";
import { getDispatchBoard, getMortuaryBoard, TRIP_STATUS_LABEL } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import { richTextToPlain } from "@/lib/utils/rich-text";
import { StatusBadge } from "@/components/atoms/status-badge";
import { PRIORITY_TONE } from "../ambulance/trip-tone";
import { ListPanel } from "./list-panel";

const LIMIT = 6;

export function AmbulancePanel({ scope }: { scope: FacilityScope }) {
  const { data, error } = useData(() => getDispatchBoard(scope).live, [scope]);
  const rows = data?.slice(0, LIMIT).map((r) => ({
    id: r.trip.id,
    time: `${r.minutesSinceCall} min`,
    primary: <span className="font-medium">{richTextToPlain(r.trip.complaint)}</span>, // one-line row: no formatting
    secondary: `${r.trip.reference} · ${r.trip.address}${r.ambulance ? ` · ${r.ambulance.callSign}` : ""}`,
    aside: <StatusBadge tone={PRIORITY_TONE[r.trip.priority]}>{TRIP_STATUS_LABEL[r.trip.tripStatus]}</StatusBadge>,
  }));
  return <ListPanel title="Ambulance calls" description="On the road now, waiting calls first" rows={rows} error={error} empty="No calls right now" more={(data?.length ?? 0) - LIMIT} viewAll={{ href: "/ambulance", label: "Open the board" }} />;
}

/** For the mortuary attendant: bodies to receive first, then bodies kept. */
export function MortuaryPanel({ scope }: { scope: FacilityScope }) {
  const { data, error } = useData(() => getMortuaryBoard(scope), [scope]);
  const all = data && [
    ...data.awaiting.map((a) => ({ id: a.death.id, time: "To receive", primary: <span className="font-medium">{a.patientName}</span>, secondary: `${a.death.certificateNumber} · ${a.cause}`, aside: <StatusBadge tone="warn">Waiting</StatusBadge> })),
    ...data.kept.map((k) => ({
      id: k.mortuaryCase.id,
      time: `Space ${k.mortuaryCase.space}`,
      primary: <span className="font-medium">{k.patientName}</span>,
      secondary: `${k.mortuaryCase.tagNumber} · ${k.days} day(s)`,
      aside: <StatusBadge tone={k.releaseBlock ? "danger" : "ok"}>{k.releaseBlock ? "Police hold" : "Can be released"}</StatusBadge>,
    })),
  ];
  return <ListPanel title="Mortuary" description="Bodies to receive, then bodies kept" rows={all?.slice(0, LIMIT)} error={error} empty="The cold room is empty" more={(all?.length ?? 0) - LIMIT} viewAll={{ href: "/deaths", label: "Open the mortuary" }} />;
}
