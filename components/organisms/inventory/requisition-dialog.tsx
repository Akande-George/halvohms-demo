"use client";

import { useState, type FormEvent } from "react";
import { createRequisition, getDepartments, requisitionSchema } from "@/lib/data";
import { useSession } from "@/lib/hooks/use-data";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import { ItemLinesEditor, issuesByField, toLines, type DraftLine } from "./item-lines-editor";

/** A ward or department asks its store for items. */
export function RequisitionDialog({ facilityId, open, onClose }: { facilityId: string; open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl sm:max-w-xl">{open && <RequisitionForm facilityId={facilityId} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function RequisitionForm({ facilityId, onClose }: { facilityId: string; onClose: () => void }) {
  const { user } = useSession();
  const departments = getDepartments(facilityId);
  // Start on the user's own department when it is at this facility
  const own = departments.find((d) => d.id === user?.departmentId)?.id ?? "";
  const [departmentId, setDepartmentId] = useState(own);
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = requisitionSchema.safeParse({ departmentId, lines: toLines(lines), note: note || undefined });
    if (!parsed.success) return setErrors(issuesByField(parsed.error.issues, lines));
    try {
      createRequisition(parsed.data, facilityId);
      onClose();
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>New requisition</DialogTitle>
        <DialogDescription>Ask the store for supplies. The store officer approves it, then issues the items.</DialogDescription>
      </DialogHeader>
      <FormField id="req-department" label="For which department" error={errors.departmentId}>
        <ChoiceSelect id="req-department" value={departmentId} onChange={setDepartmentId} options={departments.map((d) => ({ value: d.id, label: d.name }))} invalid={!!errors.departmentId} />
      </FormField>
      <ItemLinesEditor id="req-items" lines={lines} onChange={setLines} error={errors.lines} />
      <FormField id="req-note" label="Note for the store" optional>
        <RichTextEditor id="req-note" rows={2} value={note} onValueChange={(v) => setNote(v)} placeholder="For example: for this week's theatre list" />
      </FormField>
      {errors.form && <p className="text-sm font-medium text-destructive-foreground">{errors.form}</p>}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Send to store</Button>
      </DialogFooter>
    </form>
  );
}
