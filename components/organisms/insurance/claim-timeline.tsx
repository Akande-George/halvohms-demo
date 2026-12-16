import type { ClaimView } from "@/lib/data";
import { formatDateTime } from "@/lib/utils/time";
import { cn } from "@/lib/utils/cn";
import { RichText } from "@/components/ui/rich-text";
import { CLAIM_STATUS } from "../patients/chart/status-labels";

const DOT: Record<string, string> = {
  neutral: "bg-faint-foreground",
  info: "bg-info",
  warn: "bg-warning",
  brand: "bg-primary",
  danger: "bg-destructive",
  ok: "bg-success",
};

/** Every step the claim went through, who did it, and what they said. Newest at the bottom. */
export function ClaimTimeline({ view }: { view: ClaimView }) {
  return (
    <ol className="border-t px-5 py-4">
      {view.history.map((step, i) => {
        const status = CLAIM_STATUS[step.status];
        const last = i === view.history.length - 1;
        return (
          <li key={`${step.status}-${step.at}-${i}`} className="relative pb-4 pl-6 last:pb-0">
            {!last && <span aria-hidden className="absolute top-3 bottom-0 left-[5px] w-px bg-border" />}
            <span aria-hidden className={cn("absolute top-1.5 left-0 size-[11px] rounded-full ring-2 ring-card", DOT[status.tone])} />
            <p className="text-sm font-medium">
              {status.label}
              <span className="font-normal text-muted-foreground"> · {step.byName || "Unknown"}</span>
            </p>
            <p className="text-xs text-muted-foreground">{formatDateTime(step.at)}</p>
            <RichText value={step.note} className="mt-1 rounded-md bg-muted/70 px-2.5 py-1.5 text-sm" />
          </li>
        );
      })}
    </ol>
  );
}
