"use client";

import Link from "next/link";
import { useState } from "react";
import { Users } from "lucide-react";
import type { StaffRow } from "@/lib/data";
import { ROLE_LABELS } from "@/lib/permissions";
import type { RoleId } from "@/lib/types";
import { CodeChip } from "@/components/atoms/code-chip";
import { StatusBadge } from "@/components/atoms/status-badge";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { EmptyState } from "@/components/molecules/empty-state";
import { SearchField } from "@/components/molecules/search-field";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DAY_STATUS, EMPLOYMENT, LICENCE_STATE } from "./status-labels";

/** The staff directory: who works here, their licence, and whether they are in today. */
export function StaffPanel({ rows }: { rows: StaffRow[] }) {
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("all");
  const [showLeft, setShowLeft] = useState(false);
  const roles = [...new Set(rows.map((r) => r.practitioner.role))].sort((a, b) => ROLE_LABELS[a].localeCompare(ROLE_LABELS[b]));
  const q = query.trim().toLowerCase();
  const shown = rows
    .filter((r) => showLeft || r.practitioner.employmentStatus !== "exited")
    .filter((r) => role === "all" || r.practitioner.role === role)
    .filter((r) => !q || r.name.toLowerCase().includes(q) || r.practitioner.staffNumber.toLowerCase().includes(q) || r.practitioner.title.toLowerCase().includes(q));

  return (
    <Card className="gap-0 py-0 shadow-soft ring-border">
      <div className="flex flex-wrap items-center gap-3 px-5 py-4">
        <SearchField id="staff-search" value={query} onChange={setQuery} label="Search staff" placeholder="Name, staff number or job title" className="w-full max-w-xs" />
        <div className="w-52">
          <Label htmlFor="staff-role" className="sr-only">
            Role
          </Label>
          <ChoiceSelect id="staff-role" value={role} onChange={setRole} options={[{ value: "all", label: "Every role" }, ...roles.map((r) => ({ value: r, label: ROLE_LABELS[r as RoleId] }))]} />
        </div>
        <div className="flex items-center gap-2">
          <Switch id="staff-left" checked={showLeft} onCheckedChange={setShowLeft} />
          <Label htmlFor="staff-left">Include staff who have left</Label>
        </div>
      </div>

      {shown.length === 0 ? (
        <EmptyState icon={Users} title={rows.length === 0 ? "No staff at this facility yet" : "Nobody matches"} />
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/60 hover:bg-muted/60">
              <TableHead className="pl-5">Name</TableHead>
              <TableHead className="hidden md:table-cell">Job</TableHead>
              <TableHead className="hidden xl:table-cell">Department</TableHead>
              <TableHead>Licence</TableHead>
              <TableHead className="pr-5">Today</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((r) => {
              const p = r.practitioner;
              const employed = p.employmentStatus === "active";
              return (
                <TableRow key={p.id}>
                  <TableCell className="pl-5 whitespace-normal">
                    <Link href={`/hr/staff/${p.id}`} className="font-medium text-primary underline-offset-2 hover:underline">
                      {r.name}
                    </Link>
                    <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      <CodeChip>{p.staffNumber}</CodeChip>
                      <span className="md:hidden">{r.roleLabel}</span>
                    </span>
                  </TableCell>
                  <TableCell className="hidden whitespace-normal md:table-cell">
                    {p.title}
                    <span className="block text-xs text-muted-foreground">{r.roleLabel}</span>
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground xl:table-cell">{r.departmentName}</TableCell>
                  <TableCell>{r.licenceState !== "none" ? <StatusBadge tone={LICENCE_STATE[r.licenceState].tone}>{LICENCE_STATE[r.licenceState].label}</StatusBadge> : <span className="text-sm text-muted-foreground">–</span>}</TableCell>
                  <TableCell className="pr-5">
                    {employed ? (
                      <StatusBadge tone={DAY_STATUS[r.onLeaveToday ? "on-leave" : r.today].tone}>{DAY_STATUS[r.onLeaveToday ? "on-leave" : r.today].label}</StatusBadge>
                    ) : (
                      <StatusBadge tone={EMPLOYMENT[p.employmentStatus].tone}>{EMPLOYMENT[p.employmentStatus].label}</StatusBadge>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </Card>
  );
}
