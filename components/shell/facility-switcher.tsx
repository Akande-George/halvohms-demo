"use client";

import { Building2, Lock } from "lucide-react";
import { getMyFacilities, setActiveFacility } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import { canViewAllFacilities } from "@/lib/permissions";
import type { RoleId, Session } from "@/lib/types";
import { Code } from "@/components/ui/badge";

/**
 * Pick which facility you are looking at. Group admins also get "All
 * facilities" (the consolidated view). Staff with one facility see it locked.
 */
export function FacilitySwitcher({ role, session }: { role: RoleId; session: Session }) {
  const { data: facilities = [] } = useData(() => getMyFacilities());
  const canSeeAll = canViewAllFacilities(role);

  if (facilities.length === 1 && !canSeeAll) {
    const only = facilities[0];
    return (
      <div className="flex min-w-0 items-center gap-2 text-sm text-ink-soft" title="You are assigned to this facility only">
        <Lock aria-hidden className="size-3.5 shrink-0" />
        <span className="truncate font-medium text-ink">{only.name}</span>
        <span className="hidden md:inline">
          <Code>{only.code}</Code>
        </span>
      </div>
    );
  }

  return (
    <label className="flex min-w-0 items-center gap-2 text-sm">
      <Building2 aria-hidden className="size-4 shrink-0 text-ink-soft" />
      <span className="sr-only">Facility</span>
      <select
        name="facility"
        value={session.activeFacility}
        onChange={(e) => setActiveFacility(e.target.value)}
        className="h-9 max-w-[18rem] min-w-0 truncate rounded-md border border-line-strong bg-surface px-2 pr-7 font-medium text-ink"
      >
        {canSeeAll && <option value="all">All facilities (group view)</option>}
        {facilities.map((f) => (
          <option key={f.id} value={f.id}>
            {f.name}
          </option>
        ))}
      </select>
    </label>
  );
}
