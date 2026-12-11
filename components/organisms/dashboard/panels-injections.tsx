"use client";

import type { FacilityScope } from "@/lib/types";
import { getInjectionClinic } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import { formatDate } from "@/lib/utils/time";
import { StatusBadge } from "@/components/atoms/status-badge";
import { DOSE_STATE } from "../injections/dose-tone";
import { ListPanel } from "./list-panel";

const LIMIT = 6;

/** For nurses: booked injections due today, then overdue ones. */
export function InjectionsPanel({ scope }: { scope: FacilityScope }) {
  const { data, error } = useData(() => getInjectionClinic(scope), [scope]);
  const all = data && [...data.due, ...data.overdue];
  const rows = all?.slice(0, LIMIT).map((r) => ({
    id: r.dose.id,
    time: r.state === "missed" ? formatDate(r.dose.scheduledDate) : "Today",
    primary: <span className="font-medium">{r.patientName}</span>,
    secondary: `${r.medication} · dose ${r.dose.doseNumber} of ${r.totalDoses}`,
    aside: <StatusBadge tone={DOSE_STATE[r.state].tone}>{DOSE_STATE[r.state].label}</StatusBadge>,
  }));
  return <ListPanel title="Injection clinic" description="Booked injections due today, then overdue" rows={rows} error={error} empty="No injections due today" more={(all?.length ?? 0) - LIMIT} viewAll={{ href: "/injections", label: "Open the injection clinic" }} />;
}
