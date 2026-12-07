"use client";

import { useState, type FormEvent } from "react";
import { Archive, Plus, Trash2 } from "lucide-react";
import { addBed, getBeds, renameDepartment, setBedArchived, setDepartmentArchived, setWardArchived, updateWard } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import type { Department, Ward } from "@/lib/types";
import { koboToNaira } from "@/lib/utils/money";
import { StatusBadge } from "@/components/atoms/status-badge";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { useConfirm } from "@/components/molecules/confirm-provider";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { WARD_GENDER, WARD_TYPE } from "./labels";

const errorOf = (e: unknown) => {
  const err = e as Error & { issues?: { message: string }[] };
  return err.issues?.[0]?.message ?? err.message;
};

// ─── Department: rename or archive ──────────────────────────────────────

export function DepartmentManageDialog({ dept, onClose }: { dept: Department | null; onClose: () => void }) {
  return (
    <Dialog open={!!dept} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl sm:max-w-md">{dept && <DepartmentForm key={dept.id} dept={dept} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function DepartmentForm({ dept, onClose }: { dept: Department; onClose: () => void }) {
  const [name, setName] = useState(dept.name);
  const [error, setError] = useState<string>();
  const confirm = useConfirm();

  function save(event: FormEvent) {
    event.preventDefault();
    try {
      if (name.trim() !== dept.name) renameDepartment(dept.id, name);
      onClose();
    } catch (e) {
      setError(errorOf(e));
    }
  }
  async function archive() {
    const ok = await confirm({ title: `Archive ${dept.name}?`, description: "It is hidden from booking and new wards. Its past visits stay on record, and you can restore it later.", confirmLabel: "Archive department", kind: "archive" });
    if (!ok) return;
    try {
      setDepartmentArchived(dept.id, true);
      onClose();
    } catch (e) {
      setError(errorOf(e));
    }
  }

  return (
    <form onSubmit={save} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>Department</DialogTitle>
        <DialogDescription>Code {dept.code}. The code stays the same.</DialogDescription>
      </DialogHeader>
      <FormField id="dept-name" label="Name">
        <Input id="dept-name" className="h-10" value={name} onChange={(e) => setName(e.target.value)} />
      </FormField>
      {error && (
        <p role="alert" className="text-sm text-destructive-foreground">
          {error}
        </p>
      )}
      <DialogFooter className="sm:justify-between">
        <Button type="button" variant="destructive" onClick={archive}>
          <Archive aria-hidden /> Archive
        </Button>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit">Save</Button>
        </div>
      </DialogFooter>
    </form>
  );
}

// ─── Ward: details, beds, close ─────────────────────────────────────────

export function WardManageDialog({ ward, onClose }: { ward: Ward | null; onClose: () => void }) {
  return (
    <Dialog open={!!ward} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto rounded-2xl sm:max-w-lg">{ward && <WardForm key={ward.id} ward={ward} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function WardForm({ ward, onClose }: { ward: Ward; onClose: () => void }) {
  const [form, setForm] = useState({ name: ward.name, type: ward.type as string, gender: ward.gender as string, dailyRateNaira: String(koboToNaira(ward.dailyRateKobo)) });
  const [error, setError] = useState<string>();
  const confirm = useConfirm();
  const { data: beds = [] } = useData(() => getBeds({ scope: ward.facilityId, wardId: ward.id }), [ward.id]);
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  const run = (action: () => unknown) => {
    try {
      action();
      setError(undefined);
      return true;
    } catch (e) {
      setError(errorOf(e));
      return false;
    }
  };

  function save(event: FormEvent) {
    event.preventDefault();
    if (run(() => updateWard(ward.id, form as Parameters<typeof updateWard>[1]))) onClose();
  }
  async function close() {
    const ok = await confirm({ title: `Close ${ward.name}?`, description: "All its beds go out of use and its daily charge stops. Past admissions stay on record. You can reopen it later.", confirmLabel: "Close ward", kind: "archive" });
    if (ok && run(() => setWardArchived(ward.id, true))) onClose();
  }
  async function removeBed(id: string, label: string) {
    const ok = await confirm({ title: `Remove bed ${label}?`, description: "It no longer shows on the bed map. You can bring it back later.", confirmLabel: "Remove bed", kind: "archive" });
    if (ok) run(() => setBedArchived(id, true));
  }

  return (
    <form onSubmit={save} noValidate className="min-w-0 space-y-4">
      <DialogHeader>
        <DialogTitle>{ward.name}</DialogTitle>
        <DialogDescription>Edit the ward, add or remove beds, or close it.</DialogDescription>
      </DialogHeader>
      <div className="grid gap-3 sm:grid-cols-2 [&>*]:min-w-0">
        <FormField id="wm-name" label="Ward name">
          <Input id="wm-name" className="h-10" value={form.name} onChange={(e) => set("name")(e.target.value)} />
        </FormField>
        <FormField id="wm-rate" label="Daily charge (₦)">
          <Input id="wm-rate" className="h-10" inputMode="decimal" value={form.dailyRateNaira} onChange={(e) => set("dailyRateNaira")(e.target.value)} />
        </FormField>
        <FormField id="wm-type" label="Type">
          <ChoiceSelect id="wm-type" value={form.type} onChange={set("type")} options={Object.entries(WARD_TYPE).map(([value, label]) => ({ value, label }))} />
        </FormField>
        <FormField id="wm-gender" label="Takes">
          <ChoiceSelect id="wm-gender" value={form.gender} onChange={set("gender")} options={Object.entries(WARD_GENDER).map(([value, label]) => ({ value, label }))} />
        </FormField>
      </div>

      <fieldset className="min-w-0">
        <legend className="mb-2 text-sm font-medium">Beds ({beds.length})</legend>
        {beds.length === 0 ? (
          <p className="text-sm text-muted-foreground">No beds in use.</p>
        ) : (
          <ul className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {beds.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-1 rounded-lg border py-1 pr-1 pl-2.5 text-sm">
                <span className="truncate font-mono text-xs">{b.label}</span>
                {b.bedStatus === "occupied" || b.bedStatus === "reserved" ? (
                  <StatusBadge tone="info" dot={false}>
                    {b.bedStatus === "occupied" ? "In use" : "Held"}
                  </StatusBadge>
                ) : (
                  <Button type="button" variant="ghost" size="icon" className="size-6" aria-label={`Remove bed ${b.label}`} onClick={() => removeBed(b.id, b.label)}>
                    <Trash2 aria-hidden />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => run(() => addBed(ward.id))}>
          <Plus aria-hidden /> Add a bed
        </Button>
      </fieldset>

      {error && (
        <p role="alert" className="text-sm text-destructive-foreground">
          {error}
        </p>
      )}
      <DialogFooter className="sm:justify-between">
        <Button type="button" variant="destructive" onClick={close}>
          <Archive aria-hidden /> Close ward
        </Button>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit">Save</Button>
        </div>
      </DialogFooter>
    </form>
  );
}
