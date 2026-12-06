"use client";

import { useState } from "react";
import { Download, ScrollText, ShieldAlert } from "lucide-react";
import { exportAuditCsv, getAuditDesk, type AuditDeskFilter } from "@/lib/data";
import { useData, useSession } from "@/lib/hooks/use-data";
import type { AuditAction } from "@/lib/types";
import { downloadCsv } from "@/lib/utils/csv";
import { formatDateTime, lagosDate } from "@/lib/utils/time";
import { cn } from "@/lib/utils/cn";
import { CodeChip } from "@/components/atoms/code-chip";
import { StatusBadge } from "@/components/atoms/status-badge";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { PageHeader } from "@/components/molecules/page-header";
import { SearchField } from "@/components/molecules/search-field";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AUDIT_ACTION } from "./labels";

const PAGE = 100;

/** Every read and change, newest first. Break-glass entries stand out with their reason. */
export function AuditDesk({ initialBreakGlass }: { initialBreakGlass?: boolean }) {
  const { session } = useSession();
  const scope = session?.activeFacility ?? "all";
  const [search, setSearch] = useState("");
  const [userId, setUserId] = useState("all");
  const [action, setAction] = useState("all");
  const [resourceType, setResourceType] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [breakGlassOnly, setBreakGlass] = useState(!!initialBreakGlass);
  const [limit, setLimit] = useState(PAGE);
  const filter: AuditDeskFilter = {
    scope,
    search,
    userId: userId === "all" ? undefined : userId,
    action: action === "all" ? undefined : (action as AuditAction),
    resourceType: resourceType === "all" ? undefined : resourceType,
    from: from || undefined,
    to: to || undefined,
    breakGlassOnly,
    limit,
  };
  const { data, error } = useData(() => getAuditDesk(filter), [scope, search, userId, action, resourceType, from, to, breakGlassOnly, limit]);

  if (error) return <ErrorState error={error} />;
  const header = (
    <PageHeader
      title="Audit log"
      description="Who opened or changed what, where and when. Entries cannot be edited or removed."
      actions={
        data?.canExport && (
          <Button variant="outline" disabled={!data.total} onClick={() => downloadCsv(`audit-log-${lagosDate()}.csv`, exportAuditCsv({ ...filter, limit: data.total }))}>
            <Download aria-hidden /> Export CSV
          </Button>
        )
      }
    />
  );
  if (!data) {
    return (
      <>
        {header}
        <Skeleton className="h-[32rem] rounded-2xl" aria-busy="true" aria-label="Loading the audit log" />
      </>
    );
  }

  return (
    <>
      {header}
      <Card className="gap-0 py-0 shadow-soft ring-border">
        <div className="grid gap-3 px-5 py-4 sm:grid-cols-2 xl:grid-cols-4">
          <SearchField id="audit-search" value={search} onChange={setSearch} label="Search the log" placeholder="Words, reason, patient ID or name" />
          <div>
            <Label htmlFor="audit-user" className="sr-only">
              Who
            </Label>
            <ChoiceSelect id="audit-user" value={userId} onChange={setUserId} options={[{ value: "all", label: "Everyone" }, ...data.users.map((u) => ({ value: u.id, label: u.name }))]} />
          </div>
          <div>
            <Label htmlFor="audit-action" className="sr-only">
              Action
            </Label>
            <ChoiceSelect id="audit-action" value={action} onChange={setAction} options={[{ value: "all", label: "Every action" }, ...Object.entries(AUDIT_ACTION).map(([value, a]) => ({ value, label: a.label }))]} />
          </div>
          <div>
            <Label htmlFor="audit-type" className="sr-only">
              Record type
            </Label>
            <ChoiceSelect id="audit-type" value={resourceType} onChange={setResourceType} options={[{ value: "all", label: "Every record type" }, ...data.resourceTypes.map((t) => ({ value: t, label: t }))]} />
          </div>
          <div className="flex items-center gap-2">
            <Label htmlFor="audit-from" className="shrink-0 text-sm text-muted-foreground">
              From
            </Label>
            <Input id="audit-from" type="date" className="h-10" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="flex items-center gap-2">
            <Label htmlFor="audit-to" className="shrink-0 text-sm text-muted-foreground">
              To
            </Label>
            <Input id="audit-to" type="date" className="h-10" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
          </div>
          <div className="flex items-center gap-2 sm:col-span-2">
            <Switch id="audit-bg" checked={breakGlassOnly} onCheckedChange={setBreakGlass} />
            <Label htmlFor="audit-bg" className="flex items-center gap-1.5">
              <ShieldAlert aria-hidden className="size-4 text-destructive" /> Break-glass only ({data.breakGlassCount})
            </Label>
          </div>
        </div>

        <p className="border-t px-5 py-2 text-xs text-muted-foreground" aria-live="polite">
          {data.total} {data.total === 1 ? "entry" : "entries"}
          {data.more && `, showing the newest ${data.rows.length}`}
        </p>
        {data.rows.length === 0 ? (
          <EmptyState icon={ScrollText} title={breakGlassOnly ? "No break-glass access in this view" : "Nothing matches"} />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/60 hover:bg-muted/60">
                  <TableHead className="pl-5">When</TableHead>
                  <TableHead>Who</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>What</TableHead>
                  <TableHead className="hidden lg:table-cell">Where</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.rows.map(({ event, userName, roleLabel, facilityName, patientMpi }) => (
                  <TableRow key={event.id} className={cn(event.breakGlass && "bg-destructive-tint/60 hover:bg-destructive-tint")}>
                    <TableCell className="pl-5 align-top whitespace-nowrap tabular-nums">{formatDateTime(event.at)}</TableCell>
                    <TableCell className="align-top">
                      <span className="block font-medium">{userName}</span>
                      <span className="text-xs text-muted-foreground">{roleLabel}</span>
                    </TableCell>
                    <TableCell className="align-top">
                      <StatusBadge tone={event.breakGlass ? "danger" : AUDIT_ACTION[event.action]?.tone}>{event.breakGlass ? "Break glass" : (AUDIT_ACTION[event.action]?.label ?? event.action)}</StatusBadge>
                    </TableCell>
                    <TableCell className="max-w-md align-top whitespace-normal">
                      <span className="block">{event.summary}</span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        {event.resourceType}
                        {patientMpi && <CodeChip>{patientMpi}</CodeChip>}
                      </span>
                      {event.reason && <span className={cn("mt-1 block text-xs", event.breakGlass ? "font-medium text-destructive-foreground" : "text-muted-foreground")}>Reason: {event.reason}</span>}
                    </TableCell>
                    <TableCell className="hidden align-top lg:table-cell">{facilityName}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        {data.more && (
          <div className="border-t px-5 py-3 text-center">
            <Button variant="ghost" onClick={() => setLimit(limit + PAGE)}>
              Show {PAGE} more
            </Button>
          </div>
        )}
      </Card>
    </>
  );
}
