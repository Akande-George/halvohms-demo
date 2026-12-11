"use client";

import { useState, type FormEvent } from "react";
import {
  addDiagnosisCode,
  diagnosisCodeSchema,
  suggestIcd10Code,
} from "@/lib/data";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/**
 * Shown when a diagnosis is missing from the list: the doctor types its name
 * and ICD-10 code. It is saved to the list for everyone, then added to this visit.
 */
export function NewDiagnosisForm({
  initialName,
  onAdded,
  onCancel,
}: {
  initialName: string;
  onAdded: (code: string) => void;
  onCancel: () => void;
}) {
  const [display, setDisplay] = useState(initialName);
  // The code is filled in from the ICD-10 reference as the name is typed,
  // until the doctor types a code of their own
  const [code, setCode] = useState(
    () => suggestIcd10Code(initialName)?.code ?? "",
  );
  const [codeTyped, setCodeTyped] = useState(false);
  const suggestion = suggestIcd10Code(display);
  function changeName(name: string) {
    setDisplay(name);
    if (!codeTyped) setCode(suggestIcd10Code(name)?.code ?? "");
  }
  const [errors, setErrors] = useState<Record<string, string>>({});
  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = diagnosisCodeSchema.safeParse({ display, code });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues)
        next[String(issue.path[0])] ??= issue.message;
      return setErrors(next);
    }
    try {
      const added = addDiagnosisCode(parsed.data);
      onAdded(added.code);
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }
  return (
    <form
      onSubmit={submit}
      noValidate
      className="space-y-3 rounded-xl border bg-muted/40 p-4"
      aria-label="Add a diagnosis to the list"
    >
      <p className="text-sm font-medium">
        Add a diagnosis that is not on the list
      </p>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_9rem]">
        <FormField id="new-dx-name" label="Diagnosis" error={errors.display}>
          <Input
            id="new-dx-name"
            value={display}
            onChange={(e) => changeName(e.target.value)}
            aria-invalid={!!errors.display || undefined}
          />
        </FormField>
        <FormField
          id="new-dx-code"
          label="ICD-10 code"
          error={errors.code}
          hint="Filled in for you"
        >
          <Input
            id="new-dx-code"
            value={code}
            onChange={(e) => {
              setCode(e.target.value.toUpperCase());
              setCodeTyped(true);
            }}
            aria-invalid={!!errors.code || undefined}
            autoComplete="off"
          />
        </FormField>
      </div>
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {!codeTyped && suggestion
          ? `Code filled in automatically: ${suggestion.code} ${suggestion.name}. Change it if it is not right.`
          : !codeTyped && display.trim().length >= 3
            ? "This name is not in the ICD-10 reference. Enter the code, or try another name for it."
            : ""}
      </p>
      <p className="text-xs text-muted-foreground">
        It is saved to the diagnosis list for every facility, so others can find
        it next time. HMO claims need the ICD-10 code.
      </p>
      {errors.form && (
        <p className="text-sm text-destructive-foreground">{errors.form}</p>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit">Save and add diagnosis</Button>
      </div>
    </form>
  );
}
