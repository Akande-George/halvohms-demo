import Link from "next/link";
import type { ReactNode } from "react";
import { Barcode, Clock, TriangleAlert } from "lucide-react";
import type { LabWorkItem } from "@/lib/data";
import { unitLabel } from "@/lib/codes/loinc";
import { formatDateTime, formatTime } from "@/lib/utils/time";
import { CodeChip } from "@/components/atoms/code-chip";
import { ResultFlag } from "@/components/atoms/result-flag";
import { StatusBadge } from "@/components/atoms/status-badge";
import { cn } from "@/lib/utils/cn";

const SEX: Record<string, string> = { male: "M", female: "F", other: "Other", unknown: "" };

const PRIORITY = {
  stat: { label: "Stat", tone: "danger" },
  urgent: { label: "Urgent", tone: "warn" },
  routine: { label: "Routine", tone: "neutral" },
} as const;

function ago(minutes: number) {
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} h ${minutes % 60} min ago`;
  return `${Math.floor(minutes / (24 * 60))} d ago`;
}

/** True if any result is a critical value (LL or HH). */
export function hasCritical(item: Pick<LabWorkItem, "observations">): boolean {
  return item.observations.some((o) => o.interpretation === "LL" || o.interpretation === "HH");
}

/** The result with its unit, e.g. "6.2 g/dL" or "Positive". A panel shows a count: "8 results, 2 abnormal". */
export function resultText(item: LabWorkItem): string {
  if (item.observations.length > 1) {
    const abnormal = item.observations.filter((o) => o.interpretation && o.interpretation !== "N").length;
    return `${item.observations.length} results${abnormal ? `, ${abnormal} abnormal` : ""}`;
  }
  const o = item.observation;
  if (!o) return "";
  if (o.valueQuantity) return `${o.valueQuantity.value} ${unitLabel(o.valueQuantity.unit)}`.trim();
  return o.valueString ?? "";
}

/** One test on the lab work list: priority, patient, test, sample, result, and the buttons for the next step. */
export function LabWorkRow({ item, actions }: { item: LabWorkItem; actions?: ReactNode }) {
  const { request, test, patient } = item;
  const critical = hasCritical(item);
  const rejections = request.sampleRejections ?? [];
  return (
    <li className={cn("flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-center", critical && "bg-destructive-tint/60")}>
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <StatusBadge tone={PRIORITY[request.priority].tone} className="mt-0.5 w-16 justify-center">
          {PRIORITY[request.priority].label}
        </StatusBadge>
        <div className="min-w-0 flex-1 space-y-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-sm font-semibold text-foreground">{test.shortName}</span>
            <CodeChip>LOINC {test.loinc}</CodeChip>
            <span className="text-xs capitalize text-muted-foreground">{test.specimen}</span>
          </p>
          <p className="text-sm text-muted-foreground">
            <Link href={`/patients/${patient.id}`} className="font-medium text-foreground hover:text-primary">
              {patient.name}
            </Link>{" "}
            · {patient.age} y {SEX[patient.gender]}
            {patient.mrn && <> · <span className="font-mono text-xs">{patient.mrn}</span></>}
          </p>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span>
              {item.orderedBy} · {item.ageMinutes < 720 ? formatTime(request.requestedAt) : formatDateTime(request.requestedAt)}
            </span>
            {item.step !== "done" && (
              <span className={cn("inline-flex items-center gap-1", item.overdue && "font-medium text-destructive-foreground")}>
                <Clock aria-hidden className="size-3.5" /> {ago(item.ageMinutes)}
                {item.overdue && " · past turnaround time"}
              </span>
            )}
            {request.specimen && (
              <span className="inline-flex items-center gap-1">
                <Barcode aria-hidden className="size-3.5" /> <span className="font-mono">{request.specimen.barcode}</span>
              </span>
            )}
            {rejections.length > 0 && item.step === "collect" && (
              <span className="inline-flex items-center gap-1 font-medium text-warning-foreground">
                <TriangleAlert aria-hidden className="size-3.5" /> New sample needed: {rejections[rejections.length - 1].reason}
              </span>
            )}
          </p>
          {request.clinicalNote && <p className="text-xs text-muted-foreground">Note from doctor: {request.clinicalNote}</p>}
        </div>
      </div>

      {item.observation && (
        <div className="flex items-center gap-2 lg:w-56 lg:justify-end">
          <span className={cn("text-sm font-semibold tabular-nums", item.observations.length === 1 && "font-mono", critical ? "text-destructive-foreground" : "text-foreground")}>{resultText(item)}</span>
          {item.observations.length === 1 ? <ResultFlag flag={item.observation.interpretation} /> : critical && <StatusBadge tone="danger">Critical</StatusBadge>}
        </div>
      )}
      {actions && <div className="flex flex-wrap gap-2 lg:w-64 lg:justify-end">{actions}</div>}
    </li>
  );
}
