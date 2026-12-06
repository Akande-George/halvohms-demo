import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

export interface InfoItem {
  label: string;
  value: ReactNode;
}

/** Label and value pairs in a tidy grid, e.g. "Phone: +234 803…". Empty values show a dash. */
export function InfoList({ items, className }: { items: InfoItem[]; className?: string }) {
  return (
    <dl className={cn("grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2", className)}>
      {items.map((item) => (
        <div key={item.label} className="min-w-0">
          <dt className="text-xs text-muted-foreground">{item.label}</dt>
          <dd className="mt-0.5 truncate text-sm text-foreground">{item.value || <span className="text-faint-foreground">Not recorded</span>}</dd>
        </div>
      ))}
    </dl>
  );
}
