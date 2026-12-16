"use client";

import { useState, type FormEvent } from "react";
import { recordInjection, SITE_LABEL } from "@/lib/data";
import { useSession } from "@/lib/hooks/use-data";
import type { InjectionDose, InjectionSite } from "@/lib/types";
import { formatDate } from "@/lib/utils/time";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RichTextEditor } from "@/components/ui/rich-text-editor";

const SITES = Object.entries(SITE_LABEL).map(([value, label]) => ({ value, label }));

export interface InjectionToGive {
  dose: InjectionDose;
  patientName: string;
  medication: string;
  totalDoses: number;
}

/** The nurse records an injection they have just given. They are saved as the one who gave it. */
export function RecordInjectionDialog({ item, onClose }: { item: InjectionToGive | null; onClose: () => void }) {
  const { user } = useSession();
  const [site, setSite] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  function close() {
    setSite("");
    setNote("");
    setError("");
    onClose();
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!item) return;
    try {
      recordInjection(item.dose.id, { site: site as InjectionSite | "", note });
      close();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <Dialog open={!!item} onOpenChange={(o) => !o && close()}>
      <DialogContent className="rounded-2xl sm:max-w-md">
        <form onSubmit={submit} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>Record injection</DialogTitle>
            <DialogDescription>
              {item && `${item.patientName}: ${item.medication}, dose ${item.dose.doseNumber} of ${item.totalDoses} (due ${formatDate(item.dose.scheduledDate)}).`} Check the patient&apos;s name band and allergies first.
            </DialogDescription>
          </DialogHeader>
          <FormField id="inj-site" label="Where it was given">
            <ChoiceSelect id="inj-site" value={site} onChange={setSite} invalid={!!error && !site} placeholder="Choose the site" options={SITES} />
          </FormField>
          <FormField id="inj-note" label="Note" optional>
            <RichTextEditor id="inj-note" rows={2} value={note} onValueChange={(v) => setNote(v)} placeholder="For example: no reaction after 15 minutes" />
          </FormField>
          {user && <p className="text-sm text-muted-foreground">Given by {[user.name.prefix, user.name.given, user.name.family].filter(Boolean).join(" ")}, now. A ₦1,000 injection fee goes on the bill.</p>}
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button type="submit">Record injection</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
