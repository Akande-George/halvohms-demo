"use client";

import { SummaryList, useConfirm } from "@/components/molecules/confirm-provider";
import { useState, type FormEvent } from "react";
import { enterLabResult, labResultSchema, type LabWorkItem } from "@/lib/data";
import { interpret, rangeLabel, unitLabel } from "@/lib/codes/loinc";
import { ResultFlag } from "@/components/atoms/result-flag";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { RichText } from "@/components/ui/rich-text";
import { RichTextEditor } from "@/components/ui/rich-text-editor";

/**
 * Enter one result. Numbers are typed with the unit shown; coded tests
 * (e.g. malaria parasite) pick from their options. The flag (high, low,
 * critical) is worked out live from the LOINC reference range, so the
 * scientist sees it before saving.
 */
export function ResultDialog({ item, onClose }: { item: LabWorkItem | null; onClose: () => void }) {
  const [value, setValue] = useState("");
  const [comment, setComment] = useState("");
  const [errors, setErrors] = useState<{ value?: string; comment?: string; form?: string }>({});
  const confirm = useConfirm();

  function close() {
    setValue("");
    setComment("");
    setErrors({});
    onClose();
  }

  const test = item?.test;
  const numeric = test?.resultType === "numeric";
  // Live flag preview: only once a usable value is there
  const preview = test && value.trim() !== "" && (!numeric || !Number.isNaN(Number(value))) ? interpret(test, numeric ? Number(value) : value) : undefined;
  const critical = preview === "LL" || preview === "HH";

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!item) return;
    const parsed = labResultSchema.safeParse({ value, comment: comment || undefined });
    if (!parsed.success) {
      const issues = parsed.error.flatten().fieldErrors;
      setErrors({ value: issues.value?.[0], comment: issues.comment?.[0] });
      document.getElementById("result-value")?.focus();
      return;
    }
    if (numeric && Number.isNaN(Number(parsed.data.value))) {
      setErrors({ value: "Enter a number, for example 12.5" });
      return;
    }
    const ok = await confirm({
      title: "Save this result?",
      description: "The result goes to the senior scientist to sign off. Check the value and unit before saving.",
      confirmLabel: "Save result",
      kind: "permanent",
      details: <SummaryList rows={[["Test", `${item.test.shortName} (LOINC ${item.test.loinc})`], ["Result", `${parsed.data.value}${item.test.unit ? ` ${item.test.unit}` : ""}`], ["Flag", critical ? "Critical" : preview && preview !== "N" ? "Abnormal" : ""], ["Comment", parsed.data.comment ? <RichText key="comment" value={parsed.data.comment} /> : undefined]]} />,
    });
    if (!ok) return;
    try {
      enterLabResult(item.request.id, numeric ? Number(parsed.data.value) : parsed.data.value, parsed.data.comment);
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
            <DialogTitle>Enter result: {test?.shortName}</DialogTitle>
            <DialogDescription>
              {item?.patient.name} · sample {item?.request.specimen?.barcode}. The result stays preliminary until it is signed off.
            </DialogDescription>
          </DialogHeader>

          {test && numeric && (
            <FormField
              id="result-value"
              label={`Result (${unitLabel(test.unit) || "no unit"})`}
              error={errors.value}
              hint={`Normal range ${rangeLabel(test.referenceRange)} ${unitLabel(test.unit)}`.trim()}
            >
              <div className="flex items-center gap-3">
                <Input
                  id="result-value"
                  inputMode="decimal"
                  autoComplete="off"
                  className="h-10 w-36 font-mono"
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  aria-invalid={!!errors.value || undefined}
                  aria-describedby={errors.value ? "result-value-error" : "result-value-hint"}
                />
                <span aria-live="polite">
                  <ResultFlag flag={preview} />
                </span>
              </div>
            </FormField>
          )}

          {test && !numeric && (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Result</legend>
              <RadioGroup id="result-value" value={value} onValueChange={setValue} aria-invalid={!!errors.value || undefined}>
                {test.options?.map((option) => (
                  <div key={option} className="flex items-center gap-2">
                    <RadioGroupItem id={`opt-${option}`} value={option} />
                    <Label htmlFor={`opt-${option}`} className="font-normal">
                      {option}
                    </Label>
                    {value === option && <ResultFlag flag={preview} />}
                  </div>
                ))}
              </RadioGroup>
              {errors.value && <p className="text-xs font-medium text-destructive-foreground">{errors.value}</p>}
            </fieldset>
          )}

          {critical && (
            <p role="alert" className="rounded-lg bg-destructive-tint px-3 py-2 text-sm text-destructive-foreground">
              This is a critical value. Phone the requesting doctor ({item?.orderedBy}) now. You will record the call when you sign off.
            </p>
          )}

          <FormField id="result-comment" label="Comment" optional error={errors.comment}>
            <RichTextEditor id="result-comment" rows={2} value={comment} onValueChange={(v) => setComment(v)} placeholder="For example: repeated, same result" />
          </FormField>

          {errors.form && (
            <p role="alert" className="text-sm font-medium text-destructive-foreground">
              {errors.form}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button type="submit">Save result</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
