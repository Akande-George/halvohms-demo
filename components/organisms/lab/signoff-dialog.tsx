"use client";

import { PERMANENT_NOTE, SummaryList, useConfirm } from "@/components/molecules/confirm-provider";
import { useState, type FormEvent } from "react";
import { PhoneCall } from "lucide-react";
import { authoriseResult, criticalCallSchema, type LabWorkItem } from "@/lib/data";
import { rangeLabel, unitLabel } from "@/lib/codes/loinc";
import { ResultFlag } from "@/components/atoms/result-flag";
import { FormField } from "@/components/molecules/form-field";
import { InfoList } from "@/components/molecules/info-list";
import { resultText } from "@/components/molecules/lab-work-row";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import { richTextToPlain } from "@/lib/utils/rich-text";

/**
 * Check and sign off a result. A critical value cannot be signed off until
 * the call to the doctor is recorded (who, and what was agreed).
 */
export function SignOffDialog({ item, onClose }: { item: LabWorkItem | null; onClose: () => void }) {
  const [calledTo, setCalledTo] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<{ calledTo?: string; note?: string; form?: string }>({});
  const confirm = useConfirm();

  function close() {
    setCalledTo("");
    setNote("");
    setErrors({});
    onClose();
  }

  const flag = item?.observation?.interpretation;
  const critical = flag === "LL" || flag === "HH";

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!item) return;
    let criticalCall: { calledTo: string; note: string } | undefined;
    if (critical) {
      const parsed = criticalCallSchema.safeParse({ calledTo, note });
      if (!parsed.success) {
        const issues = parsed.error.flatten().fieldErrors;
        setErrors({ calledTo: issues.calledTo?.[0], note: issues.note?.[0] });
        document.getElementById(issues.calledTo ? "call-to" : "call-note")?.focus();
        return;
      }
      criticalCall = parsed.data;
    }
    const ok = await confirm({
      title: "Sign off this result?",
      description: `${PERMANENT_NOTE} The doctor sees it straight away.`,
      confirmLabel: "Sign off",
      kind: "permanent",
      details: <SummaryList rows={[["Test", item.test.shortName], ["Result", item.observation ? `${item.observation.valueQuantity?.value ?? item.observation.valueString ?? ""} ${item.observation.valueQuantity?.unit ?? ""}` : ""], ["Critical call", criticalCall ? `To ${criticalCall.calledTo}` : ""]]} />,
    });
    if (!ok) return;
    try {
      authoriseResult(item.request.id, { criticalCall });
      close();
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  return (
    <Dialog open={item !== null} onOpenChange={(o) => !o && close()}>
      <DialogContent className="rounded-2xl sm:max-w-md">
        <form onSubmit={submit} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>Sign off: {item?.test.shortName}</DialogTitle>
            <DialogDescription>Once signed off, the result is final and shows on the patient&apos;s chart and the doctor&apos;s screen.</DialogDescription>
          </DialogHeader>

          {item && (
            <div className="rounded-xl border p-4">
              <div className="mb-3 flex items-center gap-3">
                <span className="font-mono text-2xl font-semibold tabular-nums">{resultText(item)}</span>
                <ResultFlag flag={flag} />
              </div>
              <InfoList
                items={[
                  { label: "Patient", value: `${item.patient.name}, ${item.patient.age} y` },
                  { label: "Normal range", value: item.test.resultType === "numeric" ? `${rangeLabel(item.test.referenceRange)} ${unitLabel(item.test.unit)}` : (item.test.normalOption ?? "") },
                  { label: "Sample", value: item.request.specimen?.barcode ?? "" },
                  { label: "Entered by", value: item.enteredBy ?? "" },
                  // One line in this list, so the comment is shown without formatting
                  ...(item.report?.conclusion ? [{ label: "Comment", value: richTextToPlain(item.report.conclusion) }] : []),
                ]}
              />
            </div>
          )}

          {critical && (
            <div className="space-y-3 rounded-xl bg-destructive-tint p-4">
              <p className="flex items-center gap-2 text-sm font-semibold text-destructive-foreground">
                <PhoneCall aria-hidden className="size-4" /> Critical value: record the call to the doctor
              </p>
              <FormField id="call-to" label="Who did you speak to?" error={errors.calledTo}>
                <Input id="call-to" value={calledTo} onChange={(e) => setCalledTo(e.target.value)} placeholder={item?.orderedBy} className="bg-card" aria-invalid={!!errors.calledTo || undefined} />
              </FormField>
              <FormField id="call-note" label="What was said" error={errors.note}>
                <RichTextEditor id="call-note" rows={2} value={note} onValueChange={(v) => setNote(v)} placeholder="For example: value read back and confirmed; doctor reviewing now" className="bg-card" aria-invalid={!!errors.note || undefined} />
              </FormField>
            </div>
          )}

          {errors.form && (
            <p role="alert" className="text-sm font-medium text-destructive-foreground">
              {errors.form}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              Not yet
            </Button>
            <Button type="submit">Sign off result</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
