"use client";

import { useState, type FormEvent } from "react";
import { admitToMortuary, getFreeMortuarySpaces, mortuaryAdmitSchema, type AwaitingRow } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RichTextEditor } from "@/components/ui/rich-text-editor";

/** Receive a body: choose a cold room space and list the property that came with it. */
export function ReceiveBodyDialog({ row, onClose }: { row: AwaitingRow | null; onClose: () => void }) {
  const facilityId = row?.death.facilityId;
  const { data: spaces = [] } = useData(() => (facilityId ? getFreeMortuarySpaces(facilityId) : []), [facilityId]);
  const [space, setSpace] = useState("");
  const [property, setProperty] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  function close() {
    setSpace("");
    setProperty("");
    setErrors({});
    onClose();
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!row) return;
    const parsed = mortuaryAdmitSchema.safeParse({ space, property });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      return setErrors(next);
    }
    try {
      admitToMortuary(row.death.id, parsed.data);
      close();
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  return (
    <Dialog open={!!row} onOpenChange={(o) => !o && close()}>
      <DialogContent className="rounded-2xl sm:max-w-md">
        <form onSubmit={submit} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>Receive {row?.patientName}</DialogTitle>
            <DialogDescription>Check the name band against the death certificate {row?.death.certificateNumber}, then tag the body.</DialogDescription>
          </DialogHeader>
          <FormField id="mrt-space" label="Cold room space" error={errors.space}>
            <ChoiceSelect id="mrt-space" value={space} onChange={setSpace} invalid={!!errors.space} placeholder="Choose a free space" options={spaces.map((s) => ({ value: s, label: `Space ${s}` }))} />
          </FormField>
          <FormField id="mrt-property" label="Property received" error={errors.property} hint="Valuables, clothing and phones. Write None if there is nothing.">
            <RichTextEditor id="mrt-property" rows={2} value={property} onValueChange={(v) => setProperty(v)} aria-invalid={!!errors.property || undefined} />
          </FormField>
          {errors.form && (
            <Alert variant="destructive">
              <AlertDescription>{errors.form}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button type="submit">Receive body</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
