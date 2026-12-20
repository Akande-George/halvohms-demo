"use client";

import { SummaryList, useConfirm } from "@/components/molecules/confirm-provider";
import { useState, type FormEvent } from "react";
import { checkResultValue, enterLabResults, labResultSchema, resultFields, type LabWorkItem } from "@/lib/data";
import { unitLabel } from "@/lib/codes/loinc";
import { FormField } from "@/components/molecules/form-field";
import { previewFlag, ResultFieldsInput } from "@/components/molecules/result-fields-input";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RichText } from "@/components/ui/rich-text";
import { RichTextEditor } from "@/components/ui/rich-text-editor";

/**
 * Enter the results of a lab order. A single test has one input; a panel
 * (full blood count, E/U/Cr) has one per field. Numbers are typed with the
 * unit shown; coded results pick from their options. Each flag (high, low,
 * critical) is worked out live from the reference range, so the scientist
 * sees it before saving.
 */
export function ResultDialog({ item, onClose }: { item: LabWorkItem | null; onClose: () => void }) {
  return (
    <Dialog open={item !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl sm:max-w-xl">{item && <ResultForm key={item.request.id} item={item} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function ResultForm({ item, onClose }: { item: LabWorkItem; onClose: () => void }) {
  const fields = resultFields(item.test);
  const [values, setValues] = useState<Record<string, string>>({});
  const [comment, setComment] = useState("");
  const [errors, setErrors] = useState<{ fields: Record<string, string | undefined>; comment?: string; form?: string }>({ fields: {} });
  const confirm = useConfirm();

  const flags = fields.map((f) => previewFlag(f, values[f.code]));
  const critical = flags.some((f) => f === "LL" || f === "HH");
  const abnormal = flags.filter((f) => f && f !== "N").length;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const fieldErrors = Object.fromEntries(fields.map((f) => [f.code, checkResultValue(f, values[f.code]) ?? undefined]));
    const commentCheck = labResultSchema.shape.comment.safeParse(comment || undefined);
    const commentError = commentCheck.success ? undefined : commentCheck.error.issues[0].message;
    if (Object.values(fieldErrors).some(Boolean) || commentError) {
      setErrors({ fields: fieldErrors, comment: commentError });
      const first = fields.findIndex((f) => fieldErrors[f.code]);
      document.getElementById(`result-${Math.max(first, 0)}`)?.focus();
      return;
    }
    const resultRows: [string, string][] =
      fields.length === 1
        ? [["Result", `${values[fields[0].code]}${fields[0].unit ? ` ${unitLabel(fields[0].unit) || fields[0].unit}` : ""}`]]
        : [["Results", `${fields.length} entered${abnormal ? `, ${abnormal} outside the normal range` : ""}`]];
    const ok = await confirm({
      title: fields.length === 1 ? "Save this result?" : "Save these results?",
      description: "The result goes to the senior scientist to sign off. Check each value and unit before saving.",
      confirmLabel: fields.length === 1 ? "Save result" : "Save results",
      kind: "permanent",
      details: <SummaryList rows={[["Test", `${item.test.shortName} (${item.test.codeSystem === "LOCAL" ? "local code" : "LOINC"} ${item.test.loinc})`], ...resultRows, ["Flag", critical ? "Critical" : abnormal ? "Abnormal" : ""], ["Comment", comment.trim() ? <RichText key="comment" value={comment.trim()} /> : undefined]]} />,
    });
    if (!ok) return;
    try {
      const typed = Object.fromEntries(fields.map((f) => [f.code, f.resultType === "numeric" ? Number(values[f.code]) : values[f.code]]));
      enterLabResults(item.request.id, typed, comment.trim() || undefined);
      onClose();
    } catch (e) {
      setErrors((x) => ({ ...x, form: (e as Error).message }));
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>Enter result{fields.length > 1 ? "s" : ""}: {item.test.shortName}</DialogTitle>
        <DialogDescription>
          {item.patient.name} · sample {item.request.specimen?.barcode}
          {fields.length > 1 ? ` · ${fields.length} results` : ""}. The result stays preliminary until it is signed off.
        </DialogDescription>
      </DialogHeader>

      <ResultFieldsInput
        idPrefix="result"
        fields={fields}
        values={values}
        errors={errors.fields}
        onChange={(code, value) => {
          setValues((v) => ({ ...v, [code]: value }));
          setErrors((x) => ({ ...x, form: undefined, fields: { ...x.fields, [code]: undefined } }));
        }}
      />

      {critical && (
        <p role="alert" className="rounded-lg bg-destructive-tint px-3 py-2 text-sm text-destructive-foreground">
          This is a critical value. Phone the requesting doctor ({item.orderedBy}) now. You will record the call when you sign off.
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
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">{fields.length === 1 ? "Save result" : "Save results"}</Button>
      </DialogFooter>
    </form>
  );
}
