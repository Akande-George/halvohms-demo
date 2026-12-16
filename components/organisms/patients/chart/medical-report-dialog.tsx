"use client";

import { PERMANENT_NOTE, SummaryList, useConfirm } from "@/components/molecules/confirm-provider";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { draftMedicalReport, patientName, saveMedicalReport, type PatientChart, type ReportDraftInput } from "@/lib/data";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { RichTextEditor } from "@/components/ui/rich-text-editor";

/**
 * Write a medical report or sick note. Step 1 asks who it is for; step 2 shows
 * a draft built from the chart, which the doctor edits, saves and prints.
 */
export function MedicalReportDialog({ chart, kind, onClose }: { chart: PatientChart; kind: ReportDraftInput["kind"] | null; onClose: () => void }) {
  const router = useRouter();
  const [recipient, setRecipient] = useState("");
  const [purpose, setPurpose] = useState("");
  const [daysOff, setDaysOff] = useState("3");
  const [draft, setDraft] = useState<{ title: string; body: string } | null>(null);
  const [error, setError] = useState<string>();
  const confirm = useConfirm();
  const sick = kind === "sick-note";

  function close() {
    setDraft(null);
    setRecipient("");
    setPurpose("");
    setError(undefined);
    onClose();
  }

  async function save(thenPrint: boolean) {
    if (!kind || !draft) return;
    const ok = await confirm({
      title: "Save this report?",
      description: `${PERMANENT_NOTE} It is filed under the patient’s documents.`,
      confirmLabel: thenPrint ? "Save and print" : "Save",
      kind: "permanent",
      details: <SummaryList rows={[["Title", draft.title], ["Patient", patientName(chart.patient)]]} />,
    });
    if (!ok) return;
    try {
      const doc = saveMedicalReport(chart.patient.id, { kind, ...draft });
      close();
      if (thenPrint) router.push(`/print/documents/${doc.id}`);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <Dialog open={!!kind} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto rounded-2xl sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{sick ? "Write a sick note" : "Write a medical report"}</DialogTitle>
          <DialogDescription>{draft ? "Check and edit the draft. It was built from the chart." : "The draft is built from the diagnoses, medicines and visits in the chart."}</DialogDescription>
        </DialogHeader>
        {!draft ? (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (kind) setDraft(draftMedicalReport(chart, { kind, recipient, purpose, daysOff: Number(daysOff) }));
            }}
          >
            <FormField id="rep-to" label="Addressed to" optional>
              <Input id="rep-to" value={recipient} onChange={(e) => setRecipient(e.target.value)} placeholder="The HR manager, Nigerian Breweries, Ilorin" />
            </FormField>
            {sick ? (
              <FormField id="rep-days" label="Days off work">
                <Input id="rep-days" type="number" min={1} max={30} value={daysOff} onChange={(e) => setDaysOff(e.target.value)} className="w-28" />
              </FormField>
            ) : (
              <FormField id="rep-why" label="Why it is needed" optional>
                <Input id="rep-why" value={purpose} onChange={(e) => setPurpose(e.target.value)} placeholder="Requested by the patient for an insurance application" />
              </FormField>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={close}>
                Cancel
              </Button>
              <Button type="submit">Make the draft</Button>
            </DialogFooter>
          </form>
        ) : (
          <div className="space-y-4">
            <FormField id="rep-title" label="Title">
              <Input id="rep-title" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
            </FormField>
            <FormField id="rep-body" label="Letter">
              <RichTextEditor id="rep-body" rows={12} value={draft.body} onValueChange={(v) => setDraft({ ...draft, body: v })} />
            </FormField>
            {error && (
              <p role="alert" className="text-sm text-destructive-foreground">
                {error}
              </p>
            )}
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setDraft(null)}>
                Back
              </Button>
              <Button type="button" variant="outline" onClick={() => save(false)}>
                Save to the record
              </Button>
              <Button type="button" onClick={() => save(true)}>
                Save and print
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
