"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import { ShieldCheck } from "lucide-react";
import { addStaffMember, newStaffSchema, type NewStaffInput, type UserDesk } from "@/lib/data";
import { levelLabel, needsTwoFactor, REGULATOR_BY_ROLE, REGULATOR_NAME, ROLE_LABELS } from "@/lib/permissions";
import type { AccessLevel, Practitioner, RoleId } from "@/lib/types";
import { AccessLevelField } from "@/components/molecules/access-level-field";
import { lagosDate } from "@/lib/utils/time";
import { PERMANENT_NOTE, SummaryList, useConfirm } from "@/components/molecules/confirm-provider";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

const PREFIXES = ["Mr", "Mrs", "Miss", "Ms", "Dr", "Pharm", "Prof"];

type TextKey = "prefix" | "given" | "family" | "phone" | "email" | "title" | "hireDate" | "licenceNumber" | "licenceExpiry";

/** Add a new staff member and give them a role, facilities and two-factor sign-in. */
export function AddStaffDialog({ open, desk, onClose, onAdded }: { open: boolean; desk: UserDesk; onClose: () => void; onAdded: (staff: Practitioner) => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto rounded-2xl sm:max-w-2xl">{open && <AddStaffForm desk={desk} onClose={onClose} onAdded={onAdded} />}</DialogContent>
    </Dialog>
  );
}

function AddStaffForm({ desk, onClose, onAdded }: { desk: UserDesk; onClose: () => void; onAdded: (staff: Practitioner) => void }) {
  const confirm = useConfirm();
  const [text, setText] = useState<Record<TextKey, string>>({ prefix: "", given: "", family: "", phone: "", email: "", title: "", hireDate: lagosDate(), licenceNumber: "", licenceExpiry: "" });
  const [gender, setGender] = useState("");
  const [role, setRole] = useState<RoleId | "">("");
  const [level, setLevel] = useState<AccessLevel>("staff");
  // An admin with one facility does not need to pick it
  const [facilityIds, setFacilities] = useState<string[]>(desk.facilities.length === 1 ? [desk.facilities[0].id] : []);
  const [departmentId, setDepartment] = useState("");
  const [twoFactor, setTwoFactor] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const regulator = role ? REGULATOR_BY_ROLE[role] : undefined;
  const mustTwoFactor = !!role && needsTwoFactor(role);
  const everywhere = role === "group-super-admin";
  // Departments of the facilities ticked so far
  const departments = desk.facilities
    .filter((f) => everywhere || facilityIds.includes(f.id))
    .flatMap((f) => f.departments.map((d) => ({ value: d.id, label: desk.facilities.length > 1 ? `${d.name} (${f.name})` : d.name })));

  const field = (key: TextKey) => ({
    id: `as-${key}`,
    value: text[key],
    onChange: (e: ChangeEvent<HTMLInputElement>) => setText((t) => ({ ...t, [key]: e.target.value })),
    "aria-invalid": !!errors[key] || undefined,
  });

  function chooseRole(next: string) {
    setRole(next as RoleId);
    setLevel("staff");
    // Clinical roles and anyone who manages access always need two-factor sign-in
    if (needsTwoFactor(next as RoleId)) setTwoFactor(true);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const input: NewStaffInput = {
      ...text,
      gender: gender as NewStaffInput["gender"],
      role: role as NewStaffInput["role"],
      facilityIds: everywhere ? desk.facilities.map((f) => f.id) : facilityIds,
      departmentId,
      twoFactorEnabled: twoFactor,
      accessLevel: level,
      // Only clinical roles have a licence
      licenceNumber: regulator ? text.licenceNumber : "",
      licenceExpiry: regulator ? text.licenceExpiry : "",
    };
    const parsed = newStaffSchema.safeParse(input);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      return setErrors(next);
    }
    setErrors({});
    const where = everywhere ? "Every facility" : desk.facilities.filter((f) => facilityIds.includes(f.id)).map((f) => f.name).join(", ");
    const rows: [string, string][] = [
      ["Name", [text.prefix, text.given, text.family].filter(Boolean).join(" ")],
      ["Role", `${level === "staff" ? ROLE_LABELS[role as RoleId] : levelLabel(role as RoleId, level)}, ${text.title}`],
      ["Facilities", where],
    ];
    if (regulator) rows.push(["Licence", `${regulator} ${text.licenceNumber.toUpperCase()}`]);
    rows.push(["Two-factor", twoFactor ? "On" : "Off"]);
    const ok = await confirm({
      title: "Add this staff member?",
      description: `${PERMANENT_NOTE} They can sign in straight away with the role below.`,
      confirmLabel: "Add staff member",
      kind: "permanent",
      details: <SummaryList rows={rows} />,
    });
    if (!ok) return;
    try {
      onAdded(addStaffMember(input));
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <DialogHeader>
        <DialogTitle>Add staff member</DialogTitle>
        <DialogDescription>They get a staff number and can sign in with the role you choose. You can only give roles below your own.</DialogDescription>
      </DialogHeader>

      <fieldset className="space-y-3">
        <legend className="mb-3 text-sm font-semibold">Person</legend>
        <div className="grid gap-4 sm:grid-cols-[7rem_1fr_1fr]">
          <FormField id="as-prefix" label="Title" optional>
            <ChoiceSelect id="as-prefix" value={text.prefix} onChange={(v) => setText((t) => ({ ...t, prefix: v }))} options={PREFIXES.map((p) => ({ value: p, label: p }))} />
          </FormField>
          <FormField id="as-given" label="First name" error={errors.given}>
            <Input {...field("given")} autoComplete="off" />
          </FormField>
          <FormField id="as-family" label="Surname" error={errors.family}>
            <Input {...field("family")} autoComplete="off" />
          </FormField>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <FormField id="as-gender" label="Sex" error={errors.gender}>
            <ChoiceSelect id="as-gender" value={gender} onChange={setGender} options={[{ value: "female", label: "Female" }, { value: "male", label: "Male" }]} invalid={!!errors.gender} />
          </FormField>
          <FormField id="as-phone" label="Phone" error={errors.phone}>
            <Input {...field("phone")} inputMode="tel" placeholder="0803 123 4567" />
          </FormField>
          <FormField id="as-email" label="Work email" error={errors.email}>
            <Input {...field("email")} type="email" inputMode="email" autoComplete="off" />
          </FormField>
        </div>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="mb-3 text-sm font-semibold">Job and access</legend>
        <div className="grid gap-4 sm:grid-cols-3">
          <FormField id="as-role" label="Role" hint="What they can see and do" error={errors.role}>
            <ChoiceSelect id="as-role" value={role} onChange={chooseRole} options={desk.grantableRoles.map((r) => ({ value: r, label: ROLE_LABELS[r] }))} invalid={!!errors.role} />
          </FormField>
          <FormField id="as-title" label="Job title" error={errors.title}>
            <Input {...field("title")} placeholder="For example: Staff nurse" />
          </FormField>
          <FormField id="as-hireDate" label="Start date" error={errors.hireDate}>
            <Input {...field("hireDate")} type="date" />
          </FormField>
        </div>
        <AccessLevelField id="as-level" role={role} value={level} onChange={setLevel} />

        <div className="space-y-2">
          <p className="text-sm font-medium" id="as-facilities-label">
            Facilities
          </p>
          {everywhere ? (
            <p className="text-sm text-muted-foreground">Group admins work at every facility.</p>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2" aria-labelledby="as-facilities-label">
              {desk.facilities.map((f) => (
                <li key={f.id} className="flex items-center gap-2">
                  <Checkbox id={`as-f-${f.id}`} checked={facilityIds.includes(f.id)} onCheckedChange={(v) => setFacilities((list) => (v === true ? [...list, f.id] : list.filter((x) => x !== f.id)))} />
                  <Label htmlFor={`as-f-${f.id}`} className="font-normal">
                    {f.name}
                  </Label>
                </li>
              ))}
            </ul>
          )}
          {errors.facilityIds && <p className="text-sm text-destructive-foreground">{errors.facilityIds}</p>}
        </div>

        <FormField id="as-department" label="Department" optional>
          <ChoiceSelect id="as-department" value={departmentId} onChange={setDepartment} options={departments} />
        </FormField>
      </fieldset>

      {regulator && (
        <fieldset className="space-y-3 rounded-xl border p-4">
          <legend className="px-1 text-sm font-semibold">Practising licence</legend>
          <p className="text-sm text-muted-foreground">
            A {ROLE_LABELS[role as RoleId].toLowerCase()} must hold a valid licence from the {REGULATOR_NAME[regulator]} ({regulator}).
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="as-licenceNumber" label={`${regulator} licence number`} error={errors.licenceNumber}>
              <Input {...field("licenceNumber")} autoComplete="off" />
            </FormField>
            <FormField id="as-licenceExpiry" label="Expiry date" error={errors.licenceExpiry}>
              <Input {...field("licenceExpiry")} type="date" min={lagosDate()} />
            </FormField>
          </div>
        </fieldset>
      )}

      <div className="flex items-start justify-between gap-4 rounded-lg border p-3">
        <div>
          <Label htmlFor="as-2fa" className="flex items-center gap-1.5">
            <ShieldCheck aria-hidden className="size-4 text-primary" /> Two-factor sign-in
          </Label>
          <p className="mt-0.5 text-xs text-muted-foreground">{mustTwoFactor ? "Required for clinical staff and anyone who manages access, so it stays on." : "A code from their phone as well as a password."}</p>
        </div>
        <Switch id="as-2fa" checked={twoFactor} disabled={mustTwoFactor} onCheckedChange={setTwoFactor} />
      </div>

      {errors.form && (
        <p role="alert" className="rounded-lg bg-destructive-tint px-3 py-2 text-sm text-destructive-foreground">
          {errors.form}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Add staff member</Button>
      </DialogFooter>
    </form>
  );
}
