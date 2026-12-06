import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { cn } from "@/lib/utils/cn";

export interface DecisionOption {
  value: string;
  label: string;
  description: string;
}

/** A short list of decisions as radio cards, e.g. approve / query / reject. */
export function DecisionChoice({ id, legend, value, onChange, options, error }: { id: string; legend: string; value: string; onChange: (value: string) => void; options: DecisionOption[]; error?: string }) {
  return (
    <fieldset className="space-y-2">
      <legend className="mb-1.5 text-sm font-medium">{legend}</legend>
      <RadioGroup value={value} onValueChange={onChange} className="grid gap-2 sm:grid-cols-2" aria-invalid={!!error || undefined} aria-describedby={error ? `${id}-error` : undefined}>
        {options.map((o) => (
          <Label
            key={o.value}
            htmlFor={`${id}-${o.value}`}
            className={cn("flex cursor-pointer items-start gap-3 rounded-lg border bg-card p-3 font-normal hover:bg-accent/60", value === o.value && "border-primary bg-accent ring-1 ring-primary")}
          >
            <RadioGroupItem id={`${id}-${o.value}`} value={o.value} className="mt-0.5" />
            <span>
              <span className="block font-medium">{o.label}</span>
              <span className="block text-xs text-muted-foreground">{o.description}</span>
            </span>
          </Label>
        ))}
      </RadioGroup>
      {error && (
        <p id={`${id}-error`} className="text-sm text-destructive-foreground">
          {error}
        </p>
      )}
    </fieldset>
  );
}
