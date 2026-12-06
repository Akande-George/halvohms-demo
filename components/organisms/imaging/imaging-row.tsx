import Link from "next/link";
import type { ReactNode } from "react";
import { Clock } from "lucide-react";
import { MODALITY_LABEL, type ImagingWorkItem } from "@/lib/data";
import { formatDateTime } from "@/lib/utils/time";
import { CodeChip } from "@/components/atoms/code-chip";
import { StatusBadge } from "@/components/atoms/status-badge";

const PRIORITY = {
  stat: { label: "Stat", tone: "danger" },
  urgent: { label: "Urgent", tone: "warn" },
  routine: { label: "Routine", tone: "neutral" },
} as const;

/** One study on the imaging work list: priority, patient, study, DICOM identifiers and the next-step buttons. */
export function ImagingRow({ item, actions }: { item: ImagingWorkItem; actions?: ReactNode }) {
  const { request, test, patient } = item;
  const study = request.imaging;
  return (
    <li className="flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-center">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <StatusBadge tone={PRIORITY[request.priority].tone} className="mt-0.5 w-16 justify-center">
          {PRIORITY[request.priority].label}
        </StatusBadge>
        <div className="min-w-0 flex-1 space-y-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-sm font-semibold">{test.name}</span>
            <CodeChip>
              {test.modality} · {MODALITY_LABEL[test.modality]}
            </CodeChip>
          </p>
          <p className="text-sm text-muted-foreground">
            <Link href={`/patients/${patient.id}`} className="font-medium text-foreground hover:text-primary">
              {patient.name}
            </Link>{" "}
            · {patient.age} y{patient.mrn && <> · <span className="font-mono text-xs">{patient.mrn}</span></>}
          </p>
          {request.clinicalNote && <p className="text-sm text-muted-foreground">Reason: {request.clinicalNote}</p>}
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Clock aria-hidden className="size-3.5" /> {item.orderedBy} · {formatDateTime(request.requestedAt)}
            </span>
            {study && <span className="font-mono">Accession {study.accessionNumber}</span>}
            {study?.studyInstanceUid && <span className="font-mono break-all">Study UID {study.studyInstanceUid}</span>}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2 lg:justify-end">{actions}</div>
    </li>
  );
}
