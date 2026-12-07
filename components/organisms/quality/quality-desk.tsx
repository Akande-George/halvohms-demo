"use client";

import { useState } from "react";
import { ClipboardList, Plus } from "lucide-react";
import { getQualityCases, getQualityDashboard, QUALITY_KIND_LABEL, QUALITY_STATUS_LABEL, type QualityCaseRow } from "@/lib/data";
import { can } from "@/lib/permissions";
import { useData, useSession } from "@/lib/hooks/use-data";
import { formatDate } from "@/lib/utils/time";
import { StatusBadge } from "@/components/atoms/status-badge";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { PageHeader } from "@/components/molecules/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CaseDialog } from "./case-dialog";
import { caseTone } from "./case-tone";
import { NewCaseDialog } from "./new-case-dialog";
import { QualityMeasures } from "./quality-measures";

const FILTERS = [
  { value: "not-closed", label: "Open and being looked into" },
  { value: "closed", label: "Closed" },
  { value: "all", label: "All cases" },
];

/**
 * The quality control officer's desk: how care is going at this facility
 * (waiting, medicines, warning scores, lab delays, readmissions, claims),
 * and the incident and feedback log.
 */
export function QualityDesk() {
  const { user, session } = useSession();
  const scope = session?.activeFacility ?? "all";
  const [filter, setFilter] = useState("not-closed");
  const [openId, setOpenId] = useState<string | null>(null);
  const [logging, setLogging] = useState(false);
  const { data: dashboard, error } = useData(() => getQualityDashboard(scope), [scope]);
  const { data: cases, error: casesError } = useData(
    () => getQualityCases({ scope, status: filter === "all" ? undefined : (filter as "not-closed" | "closed") }),
    [scope, filter],
  );
  if (!user) return null;
  const canLog = can(user, "quality", "create") && scope !== "all";
  const canUpdate = can(user, "quality", "update");
  // Look the open case up again on every render so it shows changes straight away
  const openRow = openId ? (getQualityCases({ scope }).find((r) => r.qualityCase.id === openId) ?? null) : null;
  const open = dashboard?.openCases;

  return (
    <>
      <PageHeader
        title="Quality and patient safety"
        description="How care is going here, and every incident, complaint, compliment and suggestion until it is closed."
        actions={
          canLog ? (
            <Button onClick={() => setLogging(true)}>
              <Plus aria-hidden /> Log a case
            </Button>
          ) : undefined
        }
      />
      <Tabs defaultValue="measures" className="gap-4">
        <TabsList>
          <TabsTrigger value="measures">How care is going</TabsTrigger>
          <TabsTrigger value="cases">
            Incidents and feedback{open ? ` (${open.incident + open.complaint + open.compliment + open.suggestion})` : ""}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="measures" className="space-y-4">
          {error && <ErrorState error={error} />}
          {!dashboard && !error && (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <Skeleton key={i} className="h-28" />
              ))}
            </div>
          )}
          {dashboard && <QualityMeasures measures={dashboard.measures} />}
          {dashboard && open && (
            <Card className="p-4 text-sm text-muted-foreground">
              Open in the log: <span className="font-medium text-foreground">{open.incident} incidents</span> ({dashboard.severeOpen} severe), {open.complaint} complaints, {open.compliment} compliments to share, {open.suggestion} suggestions.
            </Card>
          )}
        </TabsContent>

        <TabsContent value="cases" className="space-y-3">
          <div className="max-w-xs">
            <ChoiceSelect id="qc-filter" value={filter} onChange={setFilter} options={FILTERS} />
          </div>
          {casesError && <ErrorState error={casesError} />}
          {!cases && !casesError && (
            <div className="space-y-2">
              <Skeleton className="h-20" />
              <Skeleton className="h-20" />
            </div>
          )}
          {cases?.length === 0 && (
            <Card>
              <EmptyState icon={ClipboardList} title={filter === "closed" ? "No closed cases yet" : "Nothing open"}>
                {canLog ? "Use Log a case to record an incident, complaint, compliment or suggestion." : "Cases logged at this facility appear here."}
              </EmptyState>
            </Card>
          )}
          <ul className="space-y-2">
            {cases?.map((row) => (
              <li key={row.qualityCase.id}>
                <CaseCard row={row} onOpen={() => setOpenId(row.qualityCase.id)} />
              </li>
            ))}
          </ul>
        </TabsContent>
      </Tabs>
      <CaseDialog row={openRow} canUpdate={canUpdate} onClose={() => setOpenId(null)} />
      {scope !== "all" && <NewCaseDialog open={logging} facilityId={scope} onClose={() => setLogging(false)} />}
    </>
  );
}

/** One line in the log. */
function CaseCard({ row, onOpen }: { row: QualityCaseRow; onOpen: () => void }) {
  const c = row.qualityCase;
  return (
    <Card className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-foreground">{c.title}</p>
        <p className="text-xs text-muted-foreground">
          {c.reference} · {QUALITY_KIND_LABEL[c.kind]} · {formatDate(c.createdAt)}
          {row.departmentName && ` · ${row.departmentName}`}
          {row.assigneeName && ` · with ${row.assigneeName}`}
        </p>
      </div>
      <div className="flex items-center gap-2">
        {c.severity === "severe" && c.caseStatus !== "closed" && <StatusBadge tone="danger">Severe</StatusBadge>}
        <StatusBadge tone={caseTone(c)}>{QUALITY_STATUS_LABEL[c.caseStatus]}</StatusBadge>
        <Button variant="outline" size="sm" onClick={onOpen} aria-label={`Open ${c.reference}`}>
          Open
        </Button>
      </div>
    </Card>
  );
}
