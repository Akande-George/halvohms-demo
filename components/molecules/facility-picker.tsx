"use client";

import { Building2, Lock } from "lucide-react";
import { CodeChip } from "@/components/atoms/code-chip";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export interface FacilityOption {
  id: string;
  name: string;
  code: string;
}

/**
 * Choose which facility you are looking at. With one facility and no group
 * view, it is shown locked instead of as a drop-down.
 */
export function FacilityPicker({ options, value, allowAll, onChange }: { options: FacilityOption[]; value: string; allowAll: boolean; onChange: (id: string) => void }) {
  if (options.length === 1 && !allowAll) {
    const only = options[0];
    return (
      <div className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground" title="You are assigned to this facility only">
        <Lock aria-hidden className="size-3.5 shrink-0" />
        <span className="truncate font-medium text-foreground">{only.name}</span>
        <CodeChip className="hidden md:inline">{only.code}</CodeChip>
      </div>
    );
  }
  return (
    <div className="flex min-w-0 items-center gap-2">
      <Building2 aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      <Select name="facility" value={value} onValueChange={onChange}>
        <SelectTrigger aria-label="Facility" className="h-10 max-w-[18rem] min-w-0 bg-card font-medium">
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper" align="start">
          {allowAll && <SelectItem value="all">All facilities (group view)</SelectItem>}
          {options.map((f) => (
            <SelectItem key={f.id} value={f.id}>
              {f.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
