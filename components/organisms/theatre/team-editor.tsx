"use client";

import { Plus, X } from "lucide-react";
import { TEAM_ROLE_LABEL, type TeamOption } from "@/lib/data";
import type { TheatreTeamRole } from "@/lib/types";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { Button } from "@/components/ui/button";

/** One place on the team while it is being filled in. `key` keeps React rows stable. */
export interface TeamRow {
  key: number;
  role: TheatreTeamRole;
  practitionerId: string;
}

/** Order the roles appear in the role picker. */
const ROLES: TheatreTeamRole[] = ["surgeon", "assistant", "resident", "intern", "anaesthetist", "scrub-nurse", "circulating-nurse"];

let nextKey = 1;
export const newTeamRow = (role: TheatreTeamRole): TeamRow => ({ key: nextKey++, role, practitionerId: "" });

/**
 * The surgical team as a list: any number of people, and several can share a
 * role (two assistants, a resident and two interns, and so on). Each row is a
 * role and a person; a person already on the team is not offered again.
 */
export function TeamEditor({ staff, rows, onChange, error }: { staff: TeamOption[]; rows: TeamRow[]; onChange: (rows: TeamRow[]) => void; error?: string }) {
  const update = (key: number, patch: Partial<TeamRow>) => onChange(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const taken = (key: number) => new Set(rows.filter((r) => r.key !== key && r.practitionerId).map((r) => r.practitionerId));

  return (
    // Spans both columns of the form section so the boxes have room for full names
    <div className="space-y-2 sm:col-span-2">
      <ul className="space-y-2">
        {rows.map((row, index) => {
          const people = staff.filter((s) => s.roles.includes(row.role) && !taken(row.key).has(s.id));
          return (
            <li key={row.key} className="grid grid-cols-[minmax(9.5rem,2fr)_minmax(0,3fr)_auto] items-center gap-2">
              <label htmlFor={`team-role-${row.key}`} className="sr-only">
                Role {index + 1}
              </label>
              <ChoiceSelect
                id={`team-role-${row.key}`}
                value={row.role}
                // A new role means a different list of people, so clear the person
                onChange={(role) => update(row.key, { role: role as TheatreTeamRole, practitionerId: "" })}
                options={ROLES.map((r) => ({ value: r, label: TEAM_ROLE_LABEL[r] }))}
              />
              <label htmlFor={`team-person-${row.key}`} className="sr-only">
                {TEAM_ROLE_LABEL[row.role]} {index + 1}
              </label>
              <ChoiceSelect
                id={`team-person-${row.key}`}
                value={row.practitionerId}
                onChange={(practitionerId) => update(row.key, { practitionerId })}
                placeholder={people.length > 0 ? "Choose" : "Nobody available"}
                invalid={!!error && !row.practitionerId}
                options={people.map((s) => ({ value: s.id, label: `${s.name} · ${s.detail}` }))}
              />
              <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${TEAM_ROLE_LABEL[row.role].toLowerCase()} from the team`} onClick={() => onChange(rows.filter((r) => r.key !== row.key))}>
                <X aria-hidden className="size-4" />
              </Button>
            </li>
          );
        })}
      </ul>
      {error && (
        <p role="alert" className="text-xs font-medium text-destructive-foreground">
          {error}
        </p>
      )}
      <Button type="button" variant="outline" size="sm" onClick={() => onChange([...rows, newTeamRow("assistant")])}>
        <Plus aria-hidden className="size-4" /> Add team member
      </Button>
    </div>
  );
}
