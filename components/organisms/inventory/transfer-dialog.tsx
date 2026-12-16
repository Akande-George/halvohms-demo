"use client";

import { useState, type FormEvent } from "react";
import { getAllFacilities, requestTransfer, transferRequestSchema } from "@/lib/data";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import { ItemLinesEditor, issuesByField, toLines, type DraftLine } from "./item-lines-editor";

/** Ask another facility in the group to send stock here. */
export function TransferDialog({ facilityId, open, onClose }: { facilityId: string; open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl sm:max-w-xl">{open && <TransferForm facilityId={facilityId} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function TransferForm({ facilityId, onClose }: { facilityId: string; onClose: () => void }) {
  const here = getAllFacilities().find((f) => f.id === facilityId);
  const others = getAllFacilities().filter((f) => f.id !== facilityId);
  const [fromFacilityId, setFrom] = useState(others.length === 1 ? others[0].id : "");
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = transferRequestSchema.safeParse({ fromFacilityId, lines: toLines(lines), note: note || undefined });
    if (!parsed.success) return setErrors(issuesByField(parsed.error.issues, lines));
    try {
      requestTransfer(parsed.data, facilityId);
      onClose();
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>Ask another facility for stock</DialogTitle>
        <DialogDescription>
          The other facility&apos;s store sends the items to {here?.name ?? "this facility"}. Stock moves when they dispatch it and when you sign for it.
        </DialogDescription>
      </DialogHeader>
      <FormField id="trf-from" label="Send from" error={errors.fromFacilityId}>
        <ChoiceSelect id="trf-from" value={fromFacilityId} onChange={setFrom} options={others.map((f) => ({ value: f.id, label: f.name }))} invalid={!!errors.fromFacilityId} />
      </FormField>
      <ItemLinesEditor id="trf-items" lines={lines} onChange={setLines} error={errors.lines} />
      <FormField id="trf-note" label="Note" optional>
        <RichTextEditor id="trf-note" rows={2} value={note} onValueChange={(v) => setNote(v)} placeholder="For example: we ran out during the malaria season rush" />
      </FormField>
      {errors.form && <p className="text-sm font-medium text-destructive-foreground">{errors.form}</p>}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Send request</Button>
      </DialogFooter>
    </form>
  );
}
