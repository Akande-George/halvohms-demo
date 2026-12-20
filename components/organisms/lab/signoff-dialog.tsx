"use client";

import { PERMANENT_NOTE, SummaryList, useConfirm } from "@/components/molecules/confirm-provider";
import { useState, type FormEvent } from "react";
import { PhoneCall } from "lucide-react";
import { authoriseResult, criticalCallSchema, type LabWorkItem } from "@/lib/data";
import { rangeLabel, unitLabel } from "@/lib/codes/loinc";
import { ResultFlag } from "@/components/atoms/result-flag";
import { FormField } from "@/components/molecules/form-field";
import { InfoList } from "@/components/molecules/info-list";
import { hasCritical, resultText } from "@/components/molecules/lab-work-row";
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
  // A panel is critical if any of its results is
  const critical = !!item && hasCritical(item);
  const panel = (item?.observations.length ?? 0) > 1;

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
      details: <SummaryList rows={[["Test", item.test.shortName], ["Result", resultText(item)], ["Critical call", criticalCall ? `To ${criticalCall.calledTo}` : ""]]} />,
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
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl sm:max-w-lg">
        <form onSubmit={submit} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>Sign off: {item?.test.shortName}</DialogTitle>
            <DialogDescription>Once signed off, the result is final and shows on the patient&apos;s chart and the doctor&apos;s screen.</DialogDescription>
          </DialogHeader>

          {item && (
            <div className="rounded-xl border p-4">
              {panel ? (
                <table className="mb-3 w-full text-sm">
                  <caption className="sr-only">Results of {item.test.shortName}</caption>
                  <thead>
                    <tr className="text-left text-xs text-muted-foreground">
                      <th scope="col" className="pb-1 font-medium">Result</th>
                      <th scope="col" className="pb-1 font-medium">Value</th>
                      <th scope="col" className="pb-1 font-medium">Normal</th>
                      <th scope="col" className="pb-1 font-medium"><span className="sr-only">Flag</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {item.observations.map((o) => (
                      <tr key={o.id}>
                        <th scope="row" className="py-1 pr-2 text-left font-normal">{o.code.display}</th>
                        <td className="py-1 pr-2 font-mono tabular-nums">{o.valueQuantity ? `${o.valueQuantity.value} ${unitLabel(o.valueQuantity.unit)}`.trim() : o.valueString}</td>
                        <td className="py-1 pr-2 text-xs text-muted-foreground">{rangeLabel(o.referenceRange)}</td>
                        <td className="py-1 text-right"><ResultFlag flag={o.interpretation} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="mb-3 flex items-center gap-3">
                  <span className="font-mono text-2xl font-semibold tabular-nums">{resultText(item)}</span>
                  <ResultFlag flag={flag} />
                </div>
              )}
              <InfoList
                items={[
                  { label: "Patient", value: `${item.patient.name}, ${item.patient.age} y` },
                  ...(panel ? [] : [{ label: "Normal range", value: item.test.resultType === "numeric" ? `${rangeLabel(item.test.referenceRange)} ${unitLabel(item.test.unit)}` : (item.test.normalOption ?? "") }]),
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
