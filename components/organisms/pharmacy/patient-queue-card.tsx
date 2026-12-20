"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Clock, ShieldAlert } from "lucide-react";
import type { PharmacyPatientGroup, PharmacyQueueItem } from "@/lib/data";
import { StatusBadge } from "@/components/atoms/status-badge";
import { PrescriptionTicket } from "@/components/molecules/prescription-ticket";
import { Button } from "@/components/ui/button";
import { blockedReason } from "./dispense-line";

const SEX: Record<string, string> = { male: "M", female: "F", other: "Other", unknown: "" };

export function waitLabel(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
  return `${Math.floor(minutes / (24 * 60))} d`;
}

/**
 * One patient at the pharmacy counter: who they are at the top, then each
 * medicine they are waiting for. "Dispense" hands over all of them at once.
 */
export function PatientQueueCard({
  group,
  onDispenseAll,
  lineActions,
}: {
  group: PharmacyPatientGroup;
  /** Leave out when the user may not dispense */
  onDispenseAll?: () => void;
  lineActions: (item: PharmacyQueueItem) => ReactNode;
}) {
  const { patient } = group;
  const givable = group.items.filter((i) => !blockedReason(i)).length;
  const headingId = `rx-patient-${group.key.replace(/[^a-z0-9-]/gi, "-")}`;
  return (
    <li aria-labelledby={headingId}>
      <div className="flex flex-wrap items-start gap-3 bg-muted/40 px-5 py-3">
        <div className="min-w-0 flex-1 space-y-1">
          <h3 id={headingId} className="text-base font-semibold text-foreground">
            <Link href={`/patients/${patient.id}`} className="hover:text-primary">
              {patient.name}
            </Link>
          </h3>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span>
              {patient.age} y {SEX[patient.gender]}
              {patient.mrn && <> · <span className="font-mono">{patient.mrn}</span></>}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock aria-hidden className="size-3.5" /> waiting {waitLabel(group.waitingMinutes)}
            </span>
          </p>
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            <StatusBadge tone={group.payerName ? "info" : "neutral"} dot={false}>
              {group.payerName ?? "Cash patient"}
            </StatusBadge>
            {group.allergies.map((a) => (
              <StatusBadge key={a.id} tone="danger" dot={false}>
                <ShieldAlert aria-hidden className="size-3.5" /> Allergic to {a.substance}
              </StatusBadge>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge tone="brand">{group.items.length === 1 ? "1 medicine" : `${group.items.length} medicines`}</StatusBadge>
          {onDispenseAll && (
            <Button size="sm" disabled={givable === 0} onClick={onDispenseAll}>
              {givable > 1 ? `Dispense ${givable}` : "Dispense"}
            </Button>
          )}
        </div>
      </div>
      <ul className="divide-y border-t border-dashed" aria-label={`Medicines for ${patient.name}`}>
        {group.items.map((item) => (
          <PrescriptionTicket key={item.request.id} item={item} actions={lineActions(item)} underPatient />
        ))}
      </ul>
    </li>
  );
}
