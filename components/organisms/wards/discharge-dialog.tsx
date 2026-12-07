"use client";

import { PERMANENT_NOTE, SummaryList, useConfirm } from "@/components/molecules/confirm-provider";
import { useState, type FormEvent } from "react";
import { dischargePatient, dischargeSchema, type InpatientView } from "@/lib/data";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

const DISPOSITIONS = [
  { value: "home", label: "Home" },
  { value: "referred", label: "Referred to another facility" },
  { value: "against-advice", label: "Left against medical advice" },
  { value: "died", label: "Died" },
];

/**
 * Discharge: the summary starts from a draft (diagnoses and treatment this stay)
 * for the doctor to finish. Discharging bills the remaining bed-days, saves the
 * summary to the patient's documents, sends the bed for cleaning and stops doses still due.
 */
export function DischargeDialog({ view, open, onClose }: { view: InpatientView; open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl sm:max-w-xl">{open && <DischargeForm view={view} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function DischargeForm({ view, onClose }: { view: InpatientView; onClose: () => void }) {
  const [summary, setSummary] = useState(view.summaryDraft);
  const [disposition, setDisposition] = useState("home");
  const [error, setError] = useState<string>();
  const confirm = useConfirm();
  const due = view.doses.filter((d) => d.dose.adminStatus === "due").length;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = dischargeSchema.safeParse({ summary, disposition });
    if (!parsed.success) return setError(parsed.error.flatten().fieldErrors.summary?.[0] ?? "Check the form");
    // The draft has empty headings ("Condition at discharge: ") for the doctor to fill in
    const blank = parsed.data.summary.split("\n").find((line) => /:\s*$/.test(line));
    if (blank) return setError(`Fill in "${blank.replace(/:\s*$/, "")}" or remove that line.`);
    const ok = await confirm({
      title: "Discharge this patient?",
      description: `${PERMANENT_NOTE} The bed is freed and the summary is filed in the documents.`,
      confirmLabel: "Discharge",
      kind: "permanent",
      details: <SummaryList rows={[["Patient", view.patient.name], ["Discharged to", DISPOSITIONS.find((d) => d.value === parsed.data.disposition)?.label ?? parsed.data.disposition], ["Summary", parsed.data.summary.length > 240 ? `${parsed.data.summary.slice(0, 240)}…` : parsed.data.summary]]} />,
    });
    if (!ok) return;
    try {
      dischargePatient(view.encounter.id, parsed.data.summary, parsed.data.disposition);
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>Discharge {view.patient.name}</DialogTitle>
        <DialogDescription>
          Day {view.day} on {view.ward?.name}. The summary is saved to the patient&apos;s documents.
          {due > 0 && ` ${due} dose${due > 1 ? "s" : ""} still on the drug chart will be stopped.`}
        </DialogDescription>
      </DialogHeader>
      <FormField id="discharge-summary" label="Discharge summary" error={error}>
        <Textarea id="discharge-summary" rows={9} value={summary} onChange={(e) => {
            setSummary(e.target.value);
            setError(undefined);
          }} aria-invalid={!!error || undefined} />
      </FormField>
      <FormField id="discharge-to" label="Discharged to">
        <ChoiceSelect id="discharge-to" value={disposition} onChange={setDisposition} options={DISPOSITIONS} />
      </FormField>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Discharge</Button>
      </DialogFooter>
    </form>
  );
}
