"use client";

import type { FacilityScope } from "@/lib/types";
import { getDeathRegister } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import { formatDateTime } from "@/lib/utils/time";
import { StatusBadge } from "@/components/atoms/status-badge";
import { ListPanel } from "./list-panel";

const LIMIT = 6;

/** For the Medical Director: death certificates at their facility still waiting for a countersignature. */
export function CountersignPanel({ scope, facilityId }: { scope: FacilityScope; facilityId: string }) {
  const { data, error } = useData(() => getDeathRegister(scope).filter((r) => !r.countersignedBy && r.record.facilityId === facilityId), [scope, facilityId]);
  const rows = data?.slice(0, LIMIT).map((r) => ({
    id: r.record.id,
    time: formatDateTime(r.record.diedAt),
    primary: <span className="font-medium">{r.patientName}</span>,
    secondary: `${r.record.certificateNumber} · certified by ${r.certifiedBy}`,
    aside: <StatusBadge tone="warn">To countersign</StatusBadge>,
  }));
  return (
    <ListPanel
      title="Death certificates to countersign"
      description="The body cannot be released until you countersign"
      rows={rows}
      error={error}
      empty="Nothing waiting for you"
      more={(data?.length ?? 0) - LIMIT}
      viewAll={{ href: "/deaths?tab=register", label: "Open the death register" }}
    />
  );
}
