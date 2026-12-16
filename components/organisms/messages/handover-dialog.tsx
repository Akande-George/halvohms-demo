"use client";

import { useState, type FormEvent } from "react";
import { getHandoverPatients, postHandover, shiftHandoverSchema } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RichTextEditor } from "@/components/ui/rich-text-editor";

const NO_PATIENT = "none";

const FIELDS = [
  ["situation", "Situation", "What is happening now?"],
  ["background", "Background", "How did we get here?"],
  ["assessment", "Assessment", "What do you think is going on?"],
  ["recommendation", "What to do next", "What should the next shift do?"],
] as const;

/** Write a shift handover for the department group. The patient list only has inpatients you may open. */
export function HandoverDialog({ chatId, open, onClose }: { chatId: string; open: boolean; onClose: () => void }) {
  const { data: patients = [] } = useData(() => (open ? getHandoverPatients(chatId) : []), [open, chatId]);
  const [values, setValues] = useState({ situation: "", background: "", assessment: "", recommendation: "" });
  const [patientId, setPatientId] = useState(NO_PATIENT);
  const [errors, setErrors] = useState<Record<string, string>>({});

  function close() {
    setValues({ situation: "", background: "", assessment: "", recommendation: "" });
    setPatientId(NO_PATIENT);
    setErrors({});
    onClose();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = shiftHandoverSchema.safeParse({ ...values, patientId: patientId === NO_PATIENT ? "" : patientId });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      return setErrors(next);
    }
    try {
      postHandover(chatId, parsed.data);
      close();
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto rounded-2xl sm:max-w-lg">
        <form onSubmit={submit} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>Shift handover</DialogTitle>
            <DialogDescription>Tell the next shift what they need to know. Only colleagues who may open the patient will see the details.</DialogDescription>
          </DialogHeader>
          <FormField id="ho-patient" label="Patient (optional)">
            <ChoiceSelect
              id="ho-patient"
              value={patientId}
              onChange={setPatientId}
              options={[{ value: NO_PATIENT, label: "No patient" }, ...patients.map((p) => ({ value: p.id, label: p.label }))]}
            />
          </FormField>
          {FIELDS.map(([key, label, hint]) => (
            <FormField key={key} id={`ho-${key}`} label={label} hint={hint} error={errors[key]}>
              <RichTextEditor id={`ho-${key}`} rows={2} value={values[key]} onValueChange={(v) => setValues({ ...values, [key]: v })} aria-invalid={!!errors[key] || undefined} />
            </FormField>
          ))}
          {errors.form && (
            <Alert variant="destructive">
              <AlertDescription>{errors.form}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button type="submit">Post handover</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
