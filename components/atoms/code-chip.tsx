import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

/** Monospace chip for clinical identifiers: MRN, MPI id, ICD-10, LOINC, licence and facility codes. */
export function CodeChip({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn("rounded-md border bg-muted/70 px-1.5 py-px font-mono text-[0.78em] text-muted-foreground", className)}>{children}</span>;
}
