"use client";

import { useState } from "react";
import { BedDouble, Building2, CornerDownRight, Plus, Users } from "lucide-react";
import { getFacilityDesk, setDepartmentArchived, setFacilityClosed, setWardArchived, type FacilityDeskRow } from "@/lib/data";
import type { Department, Ward } from "@/lib/types";
import { useData } from "@/lib/hooks/use-data";
import { cn } from "@/lib/utils/cn";
import { CodeChip } from "@/components/atoms/code-chip";
import { StatusBadge } from "@/components/atoms/status-badge";
import { useConfirm } from "@/components/molecules/confirm-provider";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { PageHeader } from "@/components/molecules/page-header";
import { StatTile } from "@/components/molecules/stat-tile";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { FacilityDialog } from "./facility-dialog";
import { DepartmentDialog, DetailsDialog } from "./facility-edit-dialogs";
import { FACILITY_TYPE, LEVEL } from "./labels";
import { DepartmentManageDialog, WardManageDialog } from "./setup-manage-dialogs";
import { WardDialog } from "./ward-dialog";

/** Every facility in the group as a tree, with departments, wards and beds. */
export function FacilitiesDesk() {
  const { data, error } = useData(() => getFacilityDesk(), []);
  const [adding, setAdding] = useState(false);
  const [details, setDetails] = useState<FacilityDeskRow | null>(null);
  const [department, setDepartment] = useState<FacilityDeskRow | null>(null);
  const [ward, setWard] = useState<FacilityDeskRow | null>(null);
  const [created, setCreated] = useState("");
  const [editDept, setEditDept] = useState<Department | null>(null);
  const [editWard, setEditWard] = useState<Ward | null>(null);
  const [actionError, setActionError] = useState<string>();
  const confirm = useConfirm();
  const act = (action: () => unknown) => {
    try {
      action();
      setActionError(undefined);
    } catch (e) {
      setActionError((e as Error).message);
    }
  };
  async function closeFacility(row: FacilityDeskRow) {
    const ok = await confirm({
      title: `Close ${row.facility.name}?`,
      description: "It leaves the facility switcher and every list. Its patients, bills and records stay, and you can reopen it later.",
      confirmLabel: "Close facility",
      kind: "archive",
    });
    if (ok) act(() => setFacilityClosed(row.facility.id, true));
  }

  if (error) return <ErrorState error={error} />;
  const header = (
    <PageHeader
      title="Facilities"
      description="Hospitals, clinics and labs in the group, with their departments and wards."
      actions={
        data?.can.create && (
          <Button onClick={() => setAdding(true)}>
            <Plus aria-hidden /> Add a facility
          </Button>
        )
      }
    />
  );
  if (!data) {
    return (
      <>
        {header}
        <div className="space-y-4" aria-busy="true" aria-label="Loading facilities">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-44 rounded-2xl" />
          ))}
        </div>
      </>
    );
  }

  const beds = data.rows.reduce((n, r) => n + r.wards.reduce((m, w) => m + w.beds, 0), 0);
  return (
    <>
      {header}
      <div className="space-y-5">
        {created && (
          <p role="status" className="rounded-xl bg-success-tint px-4 py-3 text-sm text-success-foreground">
            {created} was added. It now shows in the facility switcher. Give staff access to it under Users and roles.
          </p>
        )}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatTile icon={Building2} tone="brand" label="Facilities" value={String(data.rows.length)} hint={`${data.rows.filter((r) => r.depth > 0).length} under a hospital`} />
          <StatTile icon={BedDouble} tone="info" label="Beds" value={String(beds)} hint={`${data.rows.reduce((n, r) => n + r.wards.length, 0)} wards`} index={1} />
          <StatTile icon={Users} tone="ok" label="Staff" value={String(data.rows.reduce((n, r) => n + r.staff, 0))} hint="Counted at each place they work" index={2} />
          <StatTile icon={Building2} tone="warn" label="Missing registry ID" value={String(data.rows.filter((r) => !r.facility.nhfrId).length)} hint="Health Facility Registry" index={3} />
        </div>

        {data.rows.length === 0 ? (
          <Card className="py-0 shadow-soft ring-border">
            <EmptyState icon={Building2} title="No facilities to show" />
          </Card>
        ) : (
          <ul className="space-y-4">
            {data.rows.map((row) => (
              <li key={row.facility.id} style={{ marginLeft: `${Math.min(row.depth, 3) * 1.5}rem` }}>
                <FacilityCard
                  row={row}
                  onDetails={() => setDetails(row)}
                  onDepartment={() => setDepartment(row)}
                  onWard={() => setWard(row)}
                  onEditDept={setEditDept}
                  onEditWard={setEditWard}
                  onRestore={(kind, id) => act(() => (kind === "dept" ? setDepartmentArchived(id, false) : setWardArchived(id, false)))}
                  onClose={data.can.create && row.facility.parentFacilityId ? () => closeFacility(row) : undefined}
                />
              </li>
            ))}
          </ul>
        )}
        {actionError && (
          <p role="alert" className="text-sm text-destructive-foreground">
            {actionError}
          </p>
        )}
        {data.closed.length > 0 && (
          <Card className="gap-2 p-5 shadow-soft ring-border">
            <h2 className="text-sm font-semibold">Closed facilities</h2>
            <ul className="divide-y">
              {data.closed.map((f) => (
                <li key={f.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span>
                    {f.name} <CodeChip>{f.code}</CodeChip>
                  </span>
                  <Button size="sm" variant="outline" onClick={() => act(() => setFacilityClosed(f.id, false))}>
                    Reopen
                  </Button>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
      <FacilityDialog
        open={adding}
        desk={data}
        onClose={() => setAdding(false)}
        onCreated={(f) => {
          setAdding(false);
          setCreated(f.name);
        }}
      />
      <DetailsDialog row={details} onClose={() => setDetails(null)} />
      <DepartmentDialog row={department} onClose={() => setDepartment(null)} />
      <WardDialog row={ward} onClose={() => setWard(null)} />
      <DepartmentManageDialog dept={editDept} onClose={() => setEditDept(null)} />
      <WardManageDialog ward={editWard} onClose={() => setEditWard(null)} />
    </>
  );
}

function FacilityCard({
  row,
  onDetails,
  onDepartment,
  onWard,
  onEditDept,
  onEditWard,
  onRestore,
  onClose,
}: {
  row: FacilityDeskRow;
  onDetails: () => void;
  onDepartment: () => void;
  onWard: () => void;
  onEditDept: (d: Department) => void;
  onEditWard: (w: Ward) => void;
  onRestore: (kind: "dept" | "ward", id: string) => void;
  onClose?: () => void;
}) {
  const f = row.facility;
  return (
    <Card className="gap-4 p-5 shadow-soft ring-border">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          {row.parentName && (
            <p className="mb-1 flex items-center gap-1 text-xs text-muted-foreground">
              <CornerDownRight aria-hidden className="size-3.5" /> Under {row.parentName}
            </p>
          )}
          <h2 className="text-lg font-semibold">{f.name}</h2>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <CodeChip>{f.code}</CodeChip>
            <span>
              {FACILITY_TYPE[f.type]} · {LEVEL[f.level]} · {f.address.city}, {f.address.state}
            </span>
          </p>
        </div>
        {f.nhfrId ? <StatusBadge tone="ok">Registry ID {f.nhfrId}</StatusBadge> : <StatusBadge tone="warn">No registry ID yet</StatusBadge>}
      </div>

      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        {[
          ["Staff", row.staff],
          ["Patients", row.patients],
          ["Beds", `${row.wards.reduce((n, w) => n + w.occupied, 0)} of ${row.wards.reduce((n, w) => n + w.beds, 0)} in use`],
          ["Prices", row.prices],
        ].map(([label, value]) => (
          <div key={label} className="rounded-lg bg-muted/50 px-3 py-2">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      <div>
        <p className="mb-1.5 text-xs font-medium text-muted-foreground">Departments ({row.departments.length})</p>
        {row.departments.length === 0 ? <p className="text-sm text-muted-foreground">None yet.</p> : (
          <ul className="flex flex-wrap gap-1.5">
            {row.departments.map((d) => (
              <li key={d.id}>
                {row.canEdit ? (
                  <button type="button" onClick={() => onEditDept(d)} className="rounded-full border bg-card px-2.5 py-1 text-xs hover:border-primary hover:text-primary" aria-label={`Edit department ${d.name}`}>
                    {d.name}
                  </button>
                ) : (
                  <span className="rounded-full border bg-card px-2.5 py-0.5 text-xs">{d.name}</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div>
        <p className="mb-1.5 text-xs font-medium text-muted-foreground">Wards ({row.wards.length})</p>
        {row.wards.length === 0 ? <p className="text-sm text-muted-foreground">No wards. Outpatient only for now.</p> : (
          <ul className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {row.wards.map(({ ward, beds, occupied }) => (
              <li key={ward.id}>
                <button
                  type="button"
                  disabled={!row.canEdit}
                  onClick={() => onEditWard(ward)}
                  aria-label={row.canEdit ? `Edit ward ${ward.name}` : undefined}
                  className={cn("flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-left text-sm", row.canEdit && "hover:border-primary")}
                >
                  <span className="truncate">{ward.name}</span>
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                    {occupied}/{beds} beds
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {row.canEdit && (row.archived.departments.length > 0 || row.archived.wards.length > 0) && (
        <div>
          <p className="mb-1.5 text-xs font-medium text-muted-foreground">Archived</p>
          <ul className="flex flex-wrap gap-1.5">
            {[...row.archived.departments.map((d) => ({ kind: "dept" as const, id: d.id, name: d.name })), ...row.archived.wards.map((w) => ({ kind: "ward" as const, id: w.id, name: w.name }))].map((a) => (
              <li key={a.id} className="flex items-center gap-1 rounded-full border border-dashed py-0.5 pr-1 pl-2.5 text-xs text-muted-foreground">
                {a.name}
                <Button size="sm" variant="ghost" className="h-6 px-2 text-xs" onClick={() => onRestore(a.kind, a.id)}>
                  Restore
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {row.canEdit && (
        <div className="flex flex-wrap gap-2 border-t pt-4">
          <Button size="sm" variant="outline" onClick={onDetails}>
            Edit details
          </Button>
          <Button size="sm" variant="outline" onClick={onDepartment}>
            <Plus aria-hidden /> Department
          </Button>
          <Button size="sm" variant="outline" onClick={onWard}>
            <Plus aria-hidden /> Ward
          </Button>
          {onClose && (
            <Button size="sm" variant="destructive" className="ml-auto" onClick={onClose}>
              Close facility
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}
