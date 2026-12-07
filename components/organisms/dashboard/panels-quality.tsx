"use client";

/** Dashboard lists for the quality control officer: counts and case titles only, no clinical notes. */
import Link from "next/link";
import type { FacilityScope } from "@/lib/types";
import { getQualityCases, getQualityDashboard, QUALITY_KIND_LABEL, QUALITY_STATUS_LABEL } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import { formatDate } from "@/lib/utils/time";
import { StatusBadge } from "@/components/atoms/status-badge";
import { ErrorState } from "@/components/molecules/error-state";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { caseTone } from "../quality/case-tone";
import { QualityMeasures } from "../quality/quality-measures";
import { ListPanel } from "./list-panel";

const LIMIT = 6;

/** How care is going: the six quality measures. */
export function QualityMeasuresPanel({ scope }: { scope: FacilityScope }) {
  const { data, error } = useData(() => getQualityDashboard(scope), [scope]);
  return (
    <Card className="gap-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold">How care is going</h2>
        <Link href="/quality" className="text-sm font-medium text-primary hover:underline">
          Open quality desk
        </Link>
      </div>
      {error && <ErrorState error={error} />}
      {!data && !error && <Skeleton className="h-48" />}
      {data && <QualityMeasures measures={data.measures} />}
    </Card>
  );
}

/** Open incidents and feedback, most serious first. */
export function QualityCasesPanel({ scope }: { scope: FacilityScope }) {
  const { data, error } = useData(() => getQualityCases({ scope, status: "not-closed" }), [scope]);
  const rows = data?.slice(0, LIMIT).map(({ qualityCase: c, departmentName }) => ({
    id: c.id,
    time: formatDate(c.createdAt),
    primary: <span className="font-medium">{c.title}</span>,
    secondary: `${c.reference} · ${QUALITY_KIND_LABEL[c.kind]}${departmentName ? ` · ${departmentName}` : ""}`,
    aside: <StatusBadge tone={caseTone(c)}>{c.severity === "severe" ? "Severe" : QUALITY_STATUS_LABEL[c.caseStatus]}</StatusBadge>,
  }));
  return <ListPanel title="Incidents and feedback" description="Not yet closed, most serious first" rows={rows} error={error} empty="Nothing open" more={(data?.length ?? 0) - LIMIT} viewAll={{ href: "/quality", label: "Open the log" }} />;
}
