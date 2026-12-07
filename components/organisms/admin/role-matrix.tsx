"use client";

import { useState } from "react";
import { Check, Minus } from "lucide-react";
import type { RoleMatrixRow } from "@/lib/data";
import type { Action, Resource } from "@/lib/permissions";
import { cn } from "@/lib/utils/cn";
import { StatusBadge } from "@/components/atoms/status-badge";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const ACTIONS: { key: Action; label: string }[] = [
  { key: "view", label: "See" },
  { key: "create", label: "Add" },
  { key: "update", label: "Change" },
  { key: "approve", label: "Sign off" },
  { key: "export", label: "Export" },
];

/** Plain names for each part of the system, grouped as people think of them. */
const GROUPS: { title: string; items: [Resource, string][] }[] = [
  { title: "Patients and visits", items: [["dashboard", "Dashboard"], ["patients", "Patient records"], ["consent", "Consent"], ["appointments", "Appointments"], ["queue", "Queue"], ["encounters", "Visits"]] },
  { title: "Clinical care", items: [["vitals", "Vital signs"], ["clinical-notes", "Clinical notes"], ["diagnoses", "Diagnoses"], ["lab-orders", "Lab orders"], ["lab-results", "Lab results"], ["imaging", "Imaging"], ["prescriptions", "Prescriptions"], ["inpatient", "Wards and beds"], ["nursing-notes", "Nursing notes"], ["medication-administration", "Drug chart"], ["theatre", "Theatre"], ["maternity", "Maternity"], ["immunisations", "Immunisation"]] },
  { title: "Pharmacy and stores", items: [["dispensing", "Dispensing"], ["pharmacy-stock", "Pharmacy stock"], ["inventory", "Inventory"], ["procurement", "Purchasing"]] },
  { title: "Money and insurance", items: [["billing", "Bills"], ["payments", "Payments"], ["price-list", "Price list"], ["insurance", "Insurance cover"], ["preauth", "Pre-authorisation"], ["claims", "Claims"], ["claim-review", "HMO claim review"]] },
  { title: "Staff and admin", items: [["hr", "HR records"], ["leave", "Leave"], ["roster", "Roster"], ["tasks", "Cleaning and porter tasks"], ["facilities", "Facilities"], ["users", "Users and roles"], ["reports", "Reports"], ["audit-log", "Audit log"]] },
];

/** Pick a role to see exactly what it may do. Roles are fixed in the product, so this is read only. */
export function RoleMatrix({ matrix }: { matrix: { rows: RoleMatrixRow[] } }) {
  const [selected, setSelected] = useState(matrix.rows.find((r) => r.role === "nurse")?.role ?? matrix.rows[0].role);
  const row = matrix.rows.find((r) => r.role === selected)!;

  return (
    <div className="grid gap-5 lg:grid-cols-[16rem_1fr]">
      <Card className="h-fit gap-0 py-2 shadow-soft ring-border">
        <ul role="listbox" aria-label="Roles" className="max-h-[32rem] overflow-y-auto">
          {matrix.rows.map((r) => (
            <li key={r.role}>
              <button
                type="button"
                role="option"
                aria-selected={r.role === selected}
                onClick={() => setSelected(r.role)}
                className={cn("flex w-full items-center justify-between gap-2 px-4 py-2 text-left text-sm hover:bg-muted", r.role === selected && "bg-accent font-medium text-accent-foreground")}
              >
                <span>{r.label}</span>
                <span className="text-xs text-muted-foreground tabular-nums">{r.users}</span>
              </button>
            </li>
          ))}
        </ul>
      </Card>

      <Card className="gap-0 py-0 shadow-soft ring-border">
        <div className="flex flex-wrap items-center gap-2 px-5 py-4">
          <h2 className="text-base font-semibold">{row.label}</h2>
          {row.clinical && <StatusBadge tone="info">Clinical, two-factor required</StatusBadge>}
          {row.regulator && <StatusBadge tone="brand">Licence: {row.regulator}</StatusBadge>}
          <span className="text-sm text-muted-foreground">
            {row.users} {row.users === 1 ? "person" : "people"}
          </span>
        </div>
        <div className="overflow-x-auto border-t">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/60 hover:bg-muted/60">
                <TableHead className="pl-5">Part of the system</TableHead>
                {ACTIONS.map((a) => (
                  <TableHead key={a.key} className="text-center">
                    {a.label}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {GROUPS.map((group) => {
                const items = group.items.filter(([resource]) => row.grants[resource]?.length);
                return [
                  <TableRow key={group.title} className="bg-muted/30 hover:bg-muted/30">
                    <TableCell colSpan={6} className="pl-5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                      {group.title}
                      {items.length === 0 && <span className="ml-2 font-normal normal-case">No access</span>}
                    </TableCell>
                  </TableRow>,
                  ...items.map(([resource, label]) => (
                    <TableRow key={resource}>
                      <TableCell className="pl-5">{label}</TableCell>
                      {ACTIONS.map((a) => {
                        const yes = row.grants[resource]?.includes(a.key);
                        return (
                          <TableCell key={a.key} className="text-center">
                            {yes ? <Check aria-label="Yes" className="mx-auto size-4 text-success-foreground" /> : <Minus aria-label="No" className="mx-auto size-4 text-faint-foreground" />}
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  )),
                ];
              })}
            </TableBody>
          </Table>
        </div>
      </Card>
    </div>
  );
}
