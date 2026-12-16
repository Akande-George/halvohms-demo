"use client";

import { useState, type FormEvent } from "react";
import { setDepartmentHead, type DepartmentDesk, type DepartmentRow } from "@/lib/data";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RichTextEditor } from "@/components/ui/rich-text-editor";

const NONE = "none";

/** Choose (or clear) the head of one department. A reason goes in the audit log. */
export function HeadDialog({ row, desk, onClose, onSaved }: { row: DepartmentRow | null; desk: DepartmentDesk; onClose: () => void; onSaved: (message: string) => void }) {
  return (
    <Dialog open={!!row} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl sm:max-w-lg">{row && <HeadForm row={row} desk={desk} onClose={onClose} onSaved={onSaved} />}</DialogContent>
    </Dialog>
  );
}

function HeadForm({ row, desk, onClose, onSaved }: { row: DepartmentRow; desk: DepartmentDesk; onClose: () => void; onSaved: (message: string) => void }) {
  const { department } = row;
  const [headId, setHead] = useState(row.head?.id ?? "");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  // People at this facility; staff of this department first
  const people = desk.candidates
    .filter((c) => c.facilityIds.includes(department.facilityId))
    .sort((a, b) => Number(b.departmentId === department.id) - Number(a.departmentId === department.id) || a.name.localeCompare(b.name));

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!headId) return setError("Choose who will head the department, or choose “No head”.");
    try {
      setDepartmentHead(department.id, headId === NONE ? null : headId, reason);
      const name = people.find((p) => p.id === headId)?.name;
      onSaved(name ? `${name} is now head of ${department.name}.` : `${department.name} has no head now.`);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>Head of {department.name}</DialogTitle>
        <DialogDescription>The head manages leave and the rota for this department&apos;s staff. The person they replace drops back one level.</DialogDescription>
      </DialogHeader>
      <FormField id="hd-person" label="Head of department">
        <ChoiceSelect
          id="hd-person"
          value={headId}
          onChange={setHead}
          placeholder="Choose someone"
          options={[...(row.head ? [{ value: NONE, label: "No head" }] : []), ...people.map((p) => ({ value: p.id, label: `${p.name} · ${p.title}${p.departmentId === department.id ? "" : " (other department)"}` }))]}
        />
      </FormField>
      <FormField id="hd-reason" label="Reason">
        <RichTextEditor id="hd-reason" rows={2} value={reason} onValueChange={(v) => setReason(v)} placeholder="For example: appointed by the hospital management board, March 2026" />
      </FormField>
      {error && (
        <p role="alert" className="rounded-lg bg-destructive-tint px-3 py-2 text-sm text-destructive-foreground">
          {error}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Save head</Button>
      </DialogFooter>
    </form>
  );
}
