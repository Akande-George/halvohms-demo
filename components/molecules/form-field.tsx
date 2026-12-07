import type { ReactNode } from "react";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils/cn";

/** A form label, the input, an optional hint and the error message (linked for screen readers). */
export function FormField({
  id,
  label,
  error,
  hint,
  optional,
  className,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: ReactNode;
  optional?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      {/* Wraps in narrow columns so "(optional)" never runs into the next label */}
      <Label htmlFor={id} className="flex-wrap gap-x-1.5 gap-y-0.5 leading-snug">
        {label}
        {optional && <span className="font-normal whitespace-nowrap text-faint-foreground">(optional)</span>}
      </Label>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-xs font-medium text-destructive-foreground">
          {error}
        </p>
      )}
    </div>
  );
}
