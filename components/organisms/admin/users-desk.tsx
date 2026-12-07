"use client";

import { useState } from "react";
import { KeyRound, Lock, ShieldCheck, UserCog, UserPlus, Users } from "lucide-react";
import { getRoleMatrix, getUserDesk, type UserRow } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import { ROLE_LABELS } from "@/lib/permissions";
import type { RoleId } from "@/lib/types";
import { CodeChip } from "@/components/atoms/code-chip";
import { StatusBadge } from "@/components/atoms/status-badge";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { PageHeader } from "@/components/molecules/page-header";
import { SearchField } from "@/components/molecules/search-field";
import { StatTile } from "@/components/molecules/stat-tile";
import { BOARD_TAB } from "@/components/molecules/tab-count";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AccessDialog } from "./access-dialog";
import { AddStaffDialog } from "./add-staff-dialog";
import { LevelTable } from "./level-table";
import { RoleMatrix } from "./role-matrix";

/** Who can sign in, as what, where; and what each role may do. */
export function UsersDesk({ initialTab, openAdd }: { initialTab?: string; openAdd?: boolean }) {
  const { data, error } = useData(() => getUserDesk(), []);
  const { data: matrix } = useData(() => getRoleMatrix(), []);
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("all");
  const [editing, setEditing] = useState<UserRow | null>(null);
  const [saved, setSaved] = useState("");
  // The dashboard's "Add staff member" link opens the form straight away
  const [adding, setAdding] = useState(!!openAdd);

  if (error) return <ErrorState error={error} />;
  const header = (
    <PageHeader
      title="Users and roles"
      description="Every staff member is a user. Add new staff, change what they can do and where, and see what each role allows."
      actions={
        data?.can.add && (
          <Button onClick={() => setAdding(true)}>
            <UserPlus aria-hidden /> Add staff member
          </Button>
        )
      }
    />
  );
  if (!data || !matrix) {
    return (
      <>
        {header}
        <div className="space-y-4" aria-busy="true" aria-label="Loading users">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-[104px] rounded-xl" />
            ))}
          </div>
          <Skeleton className="h-96 rounded-2xl" />
        </div>
      </>
    );
  }

  const q = query.trim().toLowerCase();
  const rows = data.rows.filter((r) => role === "all" || r.role === role).filter((r) => !q || r.name.toLowerCase().includes(q) || r.staffNumber.toLowerCase().includes(q) || r.title.toLowerCase().includes(q));
  const roles = [...new Set(data.rows.map((r) => r.role))].sort((a, b) => ROLE_LABELS[a].localeCompare(ROLE_LABELS[b]));
  const missing2fa = data.rows.filter((r) => r.twoFactorRequired && !r.twoFactorEnabled).length;

  return (
    <>
      {header}
      <div className="space-y-5">
        {saved && (
          <p role="status" className="rounded-xl bg-success-tint px-4 py-3 text-sm text-success-foreground">
            {saved}
          </p>
        )}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatTile icon={Users} tone="brand" label="Users" value={String(data.rows.filter((r) => r.employmentStatus !== "exited").length)} hint="Staff who can sign in" />
          <StatTile icon={KeyRound} tone="info" label="Roles in use" value={String(roles.length)} hint={`${matrix.rows.length} roles in total`} index={1} />
          <StatTile icon={ShieldCheck} tone="ok" label="Two-factor on" value={String(data.rows.filter((r) => r.twoFactorEnabled).length)} hint="Required for clinical staff" index={2} />
          <StatTile icon={Lock} tone={missing2fa ? "danger" : "ok"} label="Clinicians without two-factor" value={String(missing2fa)} hint={missing2fa ? "Turn it on now" : "None, as it should be"} index={3} />
        </div>

        <Tabs defaultValue={initialTab === "roles" ? "roles" : "users"} className="gap-4">
          <TabsList className="h-11 rounded-xl bg-card p-1 shadow-soft ring-1 ring-border">
            <TabsTrigger value="users" className={BOARD_TAB}>
              Users
            </TabsTrigger>
            <TabsTrigger value="roles" className={BOARD_TAB}>
              Roles and permissions
            </TabsTrigger>
          </TabsList>
          <TabsContent value="users">
            <Card className="gap-0 py-0 shadow-soft ring-border">
              <div className="flex flex-wrap items-center gap-3 px-5 py-4">
                <SearchField id="user-search" value={query} onChange={setQuery} label="Search users" placeholder="Name, staff number or job" className="w-full max-w-xs" />
                <div className="w-56">
                  <Label htmlFor="user-role" className="sr-only">
                    Role
                  </Label>
                  <ChoiceSelect id="user-role" value={role} onChange={setRole} options={[{ value: "all", label: "Every role" }, ...roles.map((r) => ({ value: r, label: ROLE_LABELS[r as RoleId] }))]} />
                </div>
              </div>
              {rows.length === 0 ? (
                <EmptyState icon={UserCog} title={data.rows.length ? "Nobody matches" : "No users yet"} />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/60 hover:bg-muted/60">
                      <TableHead className="pl-5">Name</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead className="hidden lg:table-cell">Facilities</TableHead>
                      <TableHead className="hidden md:table-cell">Two-factor</TableHead>
                      <TableHead className="pr-5 text-right">
                        <span className="sr-only">Actions</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell className="pl-5">
                          <span className="block font-medium">{r.name}</span>
                          <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                            <CodeChip>{r.staffNumber}</CodeChip> {r.title}
                            {r.demoAccount && <StatusBadge tone="brand">Demo sign-in</StatusBadge>}
                            {r.employmentStatus !== "active" && <StatusBadge tone={r.employmentStatus === "on-leave" ? "info" : "danger"}>{r.employmentStatus === "on-leave" ? "On leave" : r.employmentStatus === "suspended" ? "Suspended" : "Left"}</StatusBadge>}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span className="block">{r.roleLabel}</span>
                          {r.accessLevel !== "staff" && <StatusBadge tone={r.accessLevel === "head" ? "brand" : "info"}>{r.levelLabel}</StatusBadge>}
                          {r.heads.length > 0 && <span className="mt-0.5 block text-xs text-muted-foreground">Head of {r.heads.join(", ")}</span>}
                        </TableCell>
                        <TableCell className="hidden max-w-64 whitespace-normal lg:table-cell">{r.facilityNames.join(", ")}</TableCell>
                        <TableCell className="hidden md:table-cell">
                          {r.twoFactorEnabled ? <StatusBadge tone="ok">On</StatusBadge> : r.twoFactorRequired ? <StatusBadge tone="danger">Off, required</StatusBadge> : <StatusBadge>Off</StatusBadge>}
                        </TableCell>
                        <TableCell className="pr-5 text-right">
                          {r.locked ? (
                            <span title={r.locked} className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                              <Lock aria-hidden className="size-3.5" />
                              <span className="sr-only">{r.locked}</span>
                              <span aria-hidden className="hidden xl:inline">Fixed</span>
                            </span>
                          ) : (
                            <Button size="sm" variant="outline" onClick={() => setEditing(r)} aria-label={`Change access for ${r.name}`}>
                              Change access
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </Card>
          </TabsContent>
          <TabsContent value="roles">
            <div className="space-y-5">
              <RoleMatrix matrix={matrix} />
              <LevelTable />
            </div>
          </TabsContent>
        </Tabs>
      </div>
      <AccessDialog
        row={editing}
        desk={data}
        onClose={() => setEditing(null)}
        onSaved={(name) => {
          setEditing(null);
          setSaved(`Access for ${name} was changed and logged.`);
        }}
      />
      <AddStaffDialog
        open={adding && data.can.add}
        desk={data}
        onClose={() => setAdding(false)}
        onAdded={(staff) => {
          setAdding(false);
          setSaved(`${[staff.name.prefix, staff.name.given, staff.name.family].filter(Boolean).join(" ")} was added as staff number ${staff.staffNumber}. They can sign in now.`);
        }}
      />
    </>
  );
}
