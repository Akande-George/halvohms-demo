import type { ReactNode } from "react";

export type Tone = "neutral" | "brand" | "ok" | "warn" | "danger";

const TONES: Record<Tone, string> = {
  neutral: "bg-sunken text-ink-soft border-line",
  brand: "bg-brand-tint text-brand-strong border-brand/20",
  ok: "bg-ok-tint text-ok border-ok/20",
  warn: "bg-amber-tint text-amber-ink border-amber/40",
  danger: "bg-danger-tint text-danger border-danger/20",
};

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${TONES[tone]}`}>{children}</span>;
}

/** Monospace chip for clinical identifiers: MRN, MPI id, ICD-10, LOINC, facility codes. */
export function Code({ children }: { children: ReactNode }) {
  return <span className="rounded border border-line bg-sunken px-1.5 py-px font-mono text-[0.8em] text-ink-soft">{children}</span>;
}
