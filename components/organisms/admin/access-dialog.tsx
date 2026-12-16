"use client";

import { useState, type FormEvent } from "react";
import { ShieldCheck } from "lucide-react";
import { updateUserAccess, userAccessSchema, type UserDesk, type UserRow } from "@/lib/data";
import { needsTwoFactor, ROLE_LABELS } from "@/lib/permissions";
import type { AccessLevel, RoleId } from "@/lib/types";
import { AccessLevelField } from "@/components/molecules/access-level-field";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { RichTextEditor } from "@/components/ui/rich-text-editor";

/** Change one person's role, facilities and two-factor sign-in. A reason is always asked for. */
export function AccessDialog({ row, desk, onClose, onSaved }: { row: UserRow | null; desk: UserDesk; onClose: () => void; onSaved: (name: string) => void }) {
  return (
    <Dialog open={!!row} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl sm:max-w-lg">{row && <AccessForm row={row} desk={desk} onClose={onClose} onSaved={onSaved} />}</DialogContent>
    </Dialog>
  );
}

function AccessForm({ row, desk, onClose, onSaved }: { row: UserRow; desk: UserDesk; onClose: () => void; onSaved: (name: string) => void }) {
  const [role, setRole] = useState<RoleId>(row.role);
  const [level, setLevel] = useState<AccessLevel>(row.accessLevel);
  const [facilityIds, setFacilities] = useState<string[]>(row.facilityIds);
  const [twoFactor, setTwoFactor] = useState(row.twoFactorEnabled);
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  // Each admin can only hand out the roles below their own (the data layer checks again)
  const roles = desk.grantableRoles;
  const mustTwoFactor = needsTwoFactor(role);
  const everywhere = role === "group-super-admin";

  function chooseRole(next: string) {
    setRole(next as RoleId);
    // Levels belong to a role, so a new role starts at the standard level
    setLevel("staff");
    // Clinical roles and anyone who manages access always need two-factor sign-in
    if (needsTwoFactor(next as RoleId)) setTwoFactor(true);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = userAccessSchema.safeParse({ role, facilityIds: everywhere ? desk.facilities.map((f) => f.id) : facilityIds, twoFactorEnabled: twoFactor, accessLevel: level, reason });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      return setErrors(next);
    }
    try {
      updateUserAccess(row.id, parsed.data);
      onSaved(row.name);
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>Change access</DialogTitle>
        <DialogDescription>
          {row.name}, {row.title}. The change and your reason go in the audit log.
        </DialogDescription>
      </DialogHeader>
      <FormField id="ac-role" label="Role" hint="What they can see and do">
        <ChoiceSelect id="ac-role" value={role} onChange={chooseRole} options={roles.map((r) => ({ value: r, label: ROLE_LABELS[r] }))} />
      </FormField>
      <AccessLevelField id="ac-level" role={role} value={level} onChange={setLevel} />
      {row.heads.length > 0 && <p className="text-sm text-muted-foreground">Head of {row.heads.join(", ")}.</p>}

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Facilities</legend>
        {everywhere ? (
          <p className="text-sm text-muted-foreground">Group admins work at every facility.</p>
        ) : (
          <ul className="grid gap-2">
            {desk.facilities.map((f) => (
              <li key={f.id} className="flex items-center gap-2">
                <Checkbox id={`ac-f-${f.id}`} checked={facilityIds.includes(f.id)} onCheckedChange={(v) => setFacilities((list) => (v === true ? [...list, f.id] : list.filter((x) => x !== f.id)))} />
                <Label htmlFor={`ac-f-${f.id}`} className="font-normal">
                  {f.name}
                </Label>
              </li>
            ))}
          </ul>
        )}
        {errors.facilityIds && <p className="text-sm text-destructive">{errors.facilityIds}</p>}
      </fieldset>

      <div className="flex items-start justify-between gap-4 rounded-lg border p-3">
        <div>
          <Label htmlFor="ac-2fa" className="flex items-center gap-1.5">
            <ShieldCheck aria-hidden className="size-4 text-primary" /> Two-factor sign-in
          </Label>
          <p className="mt-0.5 text-xs text-muted-foreground">{mustTwoFactor ? "Required for clinical staff and anyone who manages access, so it stays on." : "A code from their phone as well as a password."}</p>
        </div>
        <Switch id="ac-2fa" checked={twoFactor} disabled={mustTwoFactor} onCheckedChange={setTwoFactor} />
      </div>

      <FormField id="ac-reason" label="Reason for the change" error={errors.reason}>
        <RichTextEditor id="ac-reason" rows={2} value={reason} onValueChange={(v) => setReason(v)} placeholder="For example: moved to the new clinic from January" aria-invalid={!!errors.reason || undefined} />
      </FormField>
      {errors.form && (
        <p role="alert" className="rounded-lg bg-destructive-tint px-3 py-2 text-sm text-destructive-foreground">
          {errors.form}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Save access</Button>
      </DialogFooter>
    </form>
  );
}
