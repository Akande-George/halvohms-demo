import type { LucideIcon } from "lucide-react";
import { Inbox, ShieldAlert, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";

/** Shown when a list has nothing in it. */
export function EmptyState({ icon: Icon = Inbox, title, children }: { icon?: LucideIcon; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
      <Icon aria-hidden className="size-8 text-ink-faint" strokeWidth={1.5} />
      <p className="font-medium text-ink">{title}</p>
      {children && <div className="max-w-sm text-sm text-ink-soft">{children}</div>}
    </div>
  );
}

/** Grey placeholder blocks shown while something loads. */
export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`animate-pulse rounded-md bg-sunken ${className}`} />;
}

/** Friendly version of a data-layer error (permission, not found, rule). */
export function ErrorState({ error }: { error: Error }) {
  const denied = error.name === "PermissionError" || error.name === "PatientAccessError";
  const Icon = denied ? ShieldAlert : TriangleAlert;
  return (
    <div role="alert" className="flex items-start gap-3 rounded-lg border border-danger/25 bg-danger-tint px-4 py-3 text-sm text-danger">
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
      <div>
        <p className="font-medium">{denied ? "You don't have access to this" : "Something went wrong"}</p>
        <p className="mt-0.5 text-danger/90">{error.message}</p>
      </div>
    </div>
  );
}
