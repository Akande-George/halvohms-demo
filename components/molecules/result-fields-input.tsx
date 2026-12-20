"use client";

import type { LabTestField } from "@/lib/types";
import { interpret, rangeLabel, unitLabel } from "@/lib/codes/loinc";
import { ResultFlag } from "@/components/atoms/result-flag";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

/** The flag a value would get, once it is usable (H, L, critical, abnormal). */
export function previewFlag(field: LabTestField, value: string | undefined) {
  const text = (value ?? "").trim();
  if (text === "" || (field.resultType === "numeric" && Number.isNaN(Number(text)))) return undefined;
  return interpret(field, text);
}

/**
 * One input per result: a number box with the unit and normal range, or a
 * choice for coded results. Each shows its flag as you type. A test with one
 * result gets a larger single input; a panel gets a compact row per field.
 */
export function ResultFieldsInput({
  fields,
  values,
  errors,
  onChange,
  idPrefix,
}: {
  fields: LabTestField[];
  values: Record<string, string>;
  errors: Record<string, string | undefined>;
  onChange: (code: string, value: string) => void;
  idPrefix: string;
}) {
  const single = fields.length === 1;
  return (
    <div className={single ? "" : "divide-y rounded-xl border"} role={single ? undefined : "group"} aria-label={single ? undefined : "Results"}>
      {fields.map((field, i) => {
        const id = `${idPrefix}-${i}`;
        const value = values[field.code] ?? "";
        const flag = previewFlag(field, value);
        const error = errors[field.code];
        const range = rangeLabel(field.referenceRange);
        const hint = field.resultType === "numeric" ? [range && `Normal ${range}`, unitLabel(field.unit)].filter(Boolean).join(" ") : field.normalOption ? `Normal: ${field.normalOption}` : "";

        if (field.resultType === "coded" && single) {
          return (
            <fieldset key={field.code} className="space-y-2">
              <legend className="text-sm font-medium">{field.name}</legend>
              <RadioGroup id={id} aria-label={field.name} value={value} onValueChange={(v) => onChange(field.code, v)} aria-invalid={!!error || undefined}>
                {field.options?.map((option) => (
                  <div key={option} className="flex items-center gap-2">
                    <RadioGroupItem id={`${id}-${option}`} value={option} />
                    <Label htmlFor={`${id}-${option}`} className="font-normal">
                      {option}
                    </Label>
                    {value === option && <ResultFlag flag={flag} />}
                  </div>
                ))}
              </RadioGroup>
              {error && <p className="text-xs font-medium text-destructive-foreground">{error}</p>}
            </fieldset>
          );
        }

        return (
          <div key={field.code} className={single ? "space-y-1.5" : "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-3 py-2 sm:grid-cols-[minmax(0,10rem)_9rem_minmax(0,1fr)]"}>
            <Label htmlFor={id} className={single ? "" : "text-sm"}>
              {single ? `${field.name}${field.unit ? ` (${unitLabel(field.unit) || field.unit})` : ""}` : field.name}
            </Label>
            <div className="flex items-center gap-2">
              {field.resultType === "numeric" ? (
                <Input
                  id={id}
                  inputMode="decimal"
                  autoComplete="off"
                  className={single ? "h-10 w-36 font-mono" : "h-8 w-24 font-mono"}
                  value={value}
                  onChange={(e) => onChange(field.code, e.target.value)}
                  aria-invalid={!!error || undefined}
                  aria-describedby={`${id}-hint${error ? ` ${id}-error` : ""}`}
                />
              ) : (
                <div className="w-32">
                  <ChoiceSelect id={id} value={value} onChange={(v) => onChange(field.code, v)} invalid={!!error} options={(field.options ?? []).map((o) => ({ value: o, label: o }))} />
                </div>
              )}
              <span aria-live="polite">
                <ResultFlag flag={flag} />
              </span>
            </div>
            <p id={`${id}-hint`} className="col-span-2 text-xs text-muted-foreground sm:col-span-1">
              {hint}
            </p>
            {error && (
              <p id={`${id}-error`} className="col-span-full text-xs font-medium text-destructive-foreground">
                {error}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
