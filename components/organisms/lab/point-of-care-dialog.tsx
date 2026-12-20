"use client";

import { useState, type FormEvent } from "react";
import { checkResultValue, getPointOfCareTests, recordPointOfCareTest, resultFields } from "@/lib/data";
import type { ID } from "@/lib/types";
import { useData } from "@/lib/hooks/use-data";
import { formatNaira } from "@/lib/utils/money";
import { SummaryList, useConfirm } from "@/components/molecules/confirm-provider";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { previewFlag, ResultFieldsInput } from "@/components/molecules/result-fields-input";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

export interface PointOfCareTarget {
  encounterId: ID;
  patientName: string;
}

/**
 * Record a quick test done at the bedside (malaria RDT, finger-prick
 * glucose, urine dipstick, pregnancy test, HIV rapid test, or one the
 * hospital added). The result is final at once, shows on the chart and
 * goes on the bill; it never waits in the lab.
 */
export function PointOfCareDialog({ target, onClose }: { target: PointOfCareTarget | null; onClose: () => void }) {
  return (
    <Dialog open={target !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl sm:max-w-xl">{target && <PointOfCareForm key={target.encounterId} target={target} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function PointOfCareForm({ target, onClose }: { target: PointOfCareTarget; onClose: () => void }) {
  const { data: tests } = useData(() => getPointOfCareTests());
  const [testId, setTestId] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});
  const [comment, setComment] = useState("");
  const [errors, setErrors] = useState<{ test?: string; fields: Record<string, string | undefined>; form?: string }>({ fields: {} });
  const confirm = useConfirm();
  const test = tests?.find((t) => t.id === testId);
  const fields = test ? resultFields(test) : [];

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!test) {
      setErrors({ fields: {}, test: "Choose the test you did" });
      document.getElementById("poc-test")?.focus();
      return;
    }
    const fieldErrors = Object.fromEntries(fields.map((f) => [f.code, checkResultValue(f, values[f.code]) ?? undefined]));
    if (Object.values(fieldErrors).some(Boolean)) {
      setErrors({ fields: fieldErrors });
      document.getElementById(`poc-${Math.max(0, fields.findIndex((f) => fieldErrors[f.code]))}`)?.focus();
      return;
    }
    const abnormal = fields.filter((f) => {
      const flag = previewFlag(f, values[f.code]);
      return flag && flag !== "N";
    });
    const ok = await confirm({
      title: "Save this test result?",
      description: "The result is final straight away and goes on the patient's bill.",
      confirmLabel: "Save result",
      kind: "permanent",
      details: (
        <SummaryList
          rows={[
            ["Patient", target.patientName],
            ["Test", test.shortName],
            ["Result", fields.length === 1 ? `${values[fields[0].code]} ${fields[0].unit ?? ""}`.trim() : `${fields.length} results`],
            ["Flag", abnormal.length ? `Outside normal: ${abnormal.map((f) => f.name).join(", ")}` : ""],
            ["Charge", formatNaira(test.priceKobo)],
          ]}
        />
      ),
    });
    if (!ok) return;
    try {
      const typed = Object.fromEntries(fields.map((f) => [f.code, f.resultType === "numeric" ? Number(values[f.code]) : values[f.code]]));
      recordPointOfCareTest(target.encounterId, test.id, typed, comment.trim() || undefined);
      onClose();
    } catch (e) {
      setErrors((x) => ({ ...x, form: (e as Error).message }));
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>Quick test: {target.patientName}</DialogTitle>
        <DialogDescription>For tests done at the bedside. You record the result yourself; it does not go to the lab.</DialogDescription>
      </DialogHeader>

      <FormField id="poc-test" label="Test" error={errors.test}>
        <ChoiceSelect
          id="poc-test"
          value={testId}
          invalid={!!errors.test}
          placeholder={tests?.length === 0 ? "No point-of-care tests in the catalogue" : "Choose a test…"}
          onChange={(v) => {
            setTestId(v);
            setValues({});
            setErrors({ fields: {} });
          }}
          options={(tests ?? []).map((t) => ({ value: t.id, label: `${t.shortName} · ${formatNaira(t.priceKobo)}` }))}
        />
      </FormField>

      {test && (
        <ResultFieldsInput
          idPrefix="poc"
          fields={fields}
          values={values}
          errors={errors.fields}
          onChange={(code, value) => {
            setValues((v) => ({ ...v, [code]: value }));
            setErrors((x) => ({ ...x, form: undefined, fields: { ...x.fields, [code]: undefined } }));
          }}
        />
      )}

      <FormField id="poc-comment" label="Comment" optional>
        <Textarea id="poc-comment" rows={2} maxLength={300} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="For example: faint test line" />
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
        <Button type="submit">Save result</Button>
      </DialogFooter>
    </form>
  );
}
