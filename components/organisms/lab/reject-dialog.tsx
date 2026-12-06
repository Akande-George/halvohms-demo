"use client";

import { useState, type FormEvent } from "react";
import { rejectSample, sampleRejectionSchema, type LabWorkItem } from "@/lib/data";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

const REASONS = ["Haemolysed", "Clotted", "Too little sample", "Wrong tube or container", "Unlabelled or label does not match", "Other"].map((r) => ({ value: r, label: r }));

/** Turn down a sample that cannot be tested. The order goes back to "to collect" with the reason shown. */
export function RejectDialog({ item, onClose }: { item: LabWorkItem | null; onClose: () => void }) {
  const [choice, setChoice] = useState("");
  const [other, setOther] = useState("");
  const [error, setError] = useState<string>();

  function close() {
    setChoice("");
    setOther("");
    setError(undefined);
    onClose();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!item) return;
    const parsed = sampleRejectionSchema.safeParse({ reason: choice === "Other" ? other : choice });
    if (!parsed.success) {
      setError(choice === "Other" ? "Describe the problem" : "Choose a reason");
      return;
    }
    try {
      rejectSample(item.request.id, parsed.data.reason);
      close();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <Dialog open={item !== null} onOpenChange={(o) => !o && close()}>
      <DialogContent className="rounded-2xl sm:max-w-md">
        <form onSubmit={submit} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>Reject sample</DialogTitle>
            <DialogDescription>
              {item?.test.shortName} for {item?.patient.name}. The order goes back to the collection list so a new sample is taken.
            </DialogDescription>
          </DialogHeader>
          <FormField id="reject-reason" label="Reason" error={choice !== "Other" ? error : undefined}>
            <ChoiceSelect id="reject-reason" value={choice} onChange={setChoice} options={REASONS} invalid={!!error && choice !== "Other"} />
          </FormField>
          {choice === "Other" && (
            <FormField id="reject-other" label="What is wrong with it?" error={error}>
              <Input id="reject-other" value={other} onChange={(e) => setOther(e.target.value)} aria-invalid={!!error || undefined} />
            </FormField>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              Keep sample
            </Button>
            <Button type="submit" className="bg-destructive text-white hover:bg-destructive/90">
              Reject sample
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
