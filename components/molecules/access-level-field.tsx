"use client";

import { Plus } from "lucide-react";
import { getLevelChoices } from "@/lib/data";
import type { AccessLevel, RoleId } from "@/lib/types";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";

/**
 * Pick how senior someone is within their role, for example a staff nurse,
 * a senior nurse or the Matron. Shows what the chosen level adds.
 * Hidden for roles with only one level (admins, cleaners).
 */
export function AccessLevelField({ id, role, value, onChange }: { id: string; role: RoleId | ""; value: AccessLevel; onChange: (level: AccessLevel) => void }) {
  if (!role) return null;
  const choices = getLevelChoices(role);
  if (choices.length < 2) return null;
  const chosen = choices.find((c) => c.level === value) ?? choices[0];
  return (
    <div className="space-y-2">
      <FormField id={id} label="Access level" hint="Seniority within the role. Senior and head levels add powers for their own team.">
        <ChoiceSelect id={id} value={chosen.level} onChange={(v) => onChange(v as AccessLevel)} options={choices.map((c) => ({ value: c.level, label: c.label }))} />
      </FormField>
      {chosen.adds.length > 0 && (
        <ul className="space-y-1 rounded-lg bg-accent px-3 py-2 text-sm text-accent-foreground" aria-label="This level adds">
          {chosen.adds.map((a) => (
            <li key={a} className="flex items-start gap-1.5">
              <Plus aria-hidden className="mt-0.5 size-3.5 shrink-0" /> {a}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
