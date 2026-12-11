"use client";

import { useState } from "react";
import { Crown, Network, UserX, Users } from "lucide-react";
import { getDepartmentDesk, type DepartmentRow } from "@/lib/data";
import { useData, useSession } from "@/lib/hooks/use-data";
import { CodeChip } from "@/components/atoms/code-chip";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { PageHeader } from "@/components/molecules/page-header";
import { PanelCard } from "@/components/molecules/panel-card";
import { StatTile } from "@/components/molecules/stat-tile";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { HeadDialog } from "./head-dialog";
import { MedicalDirectorPanel } from "./medical-director-panel";

const KIND = { clinical: "Clinical", diagnostic: "Diagnostic", support: "Support", administrative: "Administrative" } as const;

/** Departments at each facility, who heads them and who works in them. */
export function DepartmentsDesk() {
  const { session } = useSession();
  const scope = session?.activeFacility ?? "all";
  const { data, error } = useData(() => getDepartmentDesk(scope), [scope]);
  const [editing, setEditing] = useState<DepartmentRow | null>(null);
  const [saved, setSaved] = useState("");

  const header = <PageHeader title="Departments" description="Each department has a head. Heads manage leave and the rota for their department's staff." />;
  if (error) return <ErrorState error={error} />;
  if (!data) {
    return (
      <>
        {header}
        <div className="space-y-4" aria-busy="true" aria-label="Loading departments">
          <div className="grid grid-cols-3 gap-4">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-[104px] rounded-xl" />
            ))}
          </div>
          <Skeleton className="h-96 rounded-2xl" />
        </div>
      </>
    );
  }

  const all = data.facilities.flatMap((f) => f.rows);
  const headless = all.filter((r) => !r.head).length;

  return (
    <>
      {header}
      <div className="space-y-5">
        {saved && (
          <p role="status" className="rounded-xl bg-success-tint px-4 py-3 text-sm text-success-foreground">
            {saved}
          </p>
        )}
        <div className="grid grid-cols-3 gap-4">
          <StatTile icon={Network} tone="brand" label="Departments" value={String(all.length)} hint={`At ${data.facilities.length} ${data.facilities.length === 1 ? "facility" : "facilities"}`} />
          <StatTile icon={Crown} tone="ok" label="With a head" value={String(all.length - headless)} index={1} />
          <StatTile icon={UserX} tone={headless ? "warn" : "ok"} label="No head yet" value={String(headless)} hint={headless ? "Choose one so leave and rota have an owner" : "Every department is covered"} index={2} />
        </div>

        <MedicalDirectorPanel scope={scope} onSaved={setSaved} />
        {data.facilities.length === 0 && <EmptyState icon={Network} title="No facilities in view" />}
        {data.facilities.map((facility) => (
          <PanelCard key={facility.id} title={facility.name} description={`${facility.rows.length} departments${facility.headless ? `, ${facility.headless} without a head` : ""}`}>
            {facility.rows.length === 0 ? (
              <EmptyState icon={Network} title="No departments yet">
                Add departments on the Facilities page.
              </EmptyState>
            ) : (
              <div className="overflow-x-auto pb-2">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="pl-5">Department</TableHead>
                      <TableHead>Head</TableHead>
                      <TableHead className="hidden md:table-cell">Staff</TableHead>
                      <TableHead className="hidden lg:table-cell">Wards</TableHead>
                      {data.can.setHead && (
                        <TableHead className="pr-5 text-right">
                          <span className="sr-only">Actions</span>
                        </TableHead>
                      )}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {facility.rows.map((row) => (
                      <TableRow key={row.department.id}>
                        <TableCell className="pl-5">
                          <span className="block font-medium">{row.department.name}</span>
                          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                            <CodeChip>{row.department.code}</CodeChip> {KIND[row.department.kind]}
                          </span>
                        </TableCell>
                        <TableCell>
                          {row.head ? (
                            <>
                              <span className="block font-medium">{row.head.name}</span>
                              <span className="block text-xs text-muted-foreground">{row.head.title}</span>
                            </>
                          ) : (
                            <StatusBadge tone="warn">No head</StatusBadge>
                          )}
                        </TableCell>
                        <TableCell className="hidden max-w-72 whitespace-normal md:table-cell">
                          {row.staff.length === 0 ? (
                            <span className="text-sm text-muted-foreground">Nobody yet</span>
                          ) : (
                            <span className="flex items-start gap-1.5 text-sm">
                              <Users aria-hidden className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                              <span>
                                {row.staff
                                  .slice(0, 3)
                                  .map((s) => s.name)
                                  .join(", ")}
                                {row.staff.length > 3 && ` and ${row.staff.length - 3} more`}
                              </span>
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="hidden tabular-nums lg:table-cell">{row.wards || "–"}</TableCell>
                        {data.can.setHead && (
                          <TableCell className="pr-5 text-right">
                            <Button size="sm" variant="outline" onClick={() => setEditing(row)} aria-label={`${row.head ? "Change" : "Choose"} head of ${row.department.name}`}>
                              {row.head ? "Change head" : "Choose head"}
                            </Button>
                          </TableCell>
                        )}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </PanelCard>
        ))}
      </div>
      <HeadDialog
        row={editing}
        desk={data}
        onClose={() => setEditing(null)}
        onSaved={(message) => {
          setEditing(null);
          setSaved(`${message} The change is in the audit log.`);
        }}
      />
    </>
  );
}
