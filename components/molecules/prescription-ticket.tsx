import Link from "next/link";
import type { ReactNode } from "react";
import { Clock, PauseCircle, ShieldAlert } from "lucide-react";
import type { PharmacyQueueItem } from "@/lib/data";
import { CodeChip } from "@/components/atoms/code-chip";
import { StatusBadge } from "@/components/atoms/status-badge";
import { RichText } from "@/components/ui/rich-text";
import { cn } from "@/lib/utils/cn";

const SEX: Record<string, string> = { male: "M", female: "F", other: "Other", unknown: "" };

function waitLabel(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
  return `${Math.floor(minutes / (24 * 60))} d`;
}

/** Whether there is enough stock for what is left to hand over. */
export function stockState(item: Pick<PharmacyQueueItem, "inStock" | "remaining">) {
  if (item.inStock === 0) return { label: "Out of stock", tone: "danger" as const };
  if (item.inStock < item.remaining) return { label: `Only ${item.inStock} in stock`, tone: "warn" as const };
  return { label: `${item.inStock} in stock`, tone: "ok" as const };
}

/**
 * One prescription waiting at the pharmacy: who, what, how to take it, warnings, stock, and the buttons.
 * `underPatient` hides the patient, payer and allergies when a patient card above already shows them.
 */
export function PrescriptionTicket({ item, actions, underPatient = false }: { item: PharmacyQueueItem; actions?: ReactNode; underPatient?: boolean }) {
  const { request: rx, patient } = item;
  const onHold = rx.requestStatus === "on-hold";
  const stock = stockState(item);
  return (
    <li className={cn("flex flex-col gap-3 py-4 lg:flex-row lg:items-start", underPatient ? "px-4" : "px-5", onHold && "bg-muted/50")}>
      <div className="min-w-0 flex-1 space-y-1.5">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-sm font-semibold text-foreground">
            {rx.genericName} {rx.strength}
          </span>
          <span className="text-xs text-muted-foreground">{rx.form}</span>
          <CodeChip>{item.atcCode}</CodeChip>
        </p>
        <p className="text-sm text-foreground">
          {rx.dose}, {rx.frequency}, for {rx.durationDays} days · <span className="font-medium">quantity {rx.quantity}</span>
          {item.remaining < rx.quantity && <span className="text-muted-foreground"> ({item.remaining} still to give)</span>}
        </p>
        {rx.instructions && (
          <div className="text-xs text-muted-foreground">
            Instructions: <RichText value={rx.instructions} />
          </div>
        )}
        {!underPatient && <p className="text-sm text-muted-foreground">
          <Link href={`/patients/${patient.id}`} className="font-medium text-foreground hover:text-primary">
            {patient.name}
          </Link>{" "}
          · {patient.age} y {SEX[patient.gender]}
          {patient.mrn && <> · <span className="font-mono text-xs">{patient.mrn}</span></>}
        </p>}
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span>{item.prescriber}</span>
          <span className="inline-flex items-center gap-1">
            <Clock aria-hidden className="size-3.5" /> waiting {waitLabel(item.waitingMinutes)}
          </span>
        </p>
        {!underPatient && <div className="flex flex-wrap gap-1.5 pt-0.5">
          <StatusBadge tone={item.payerName ? "info" : "neutral"} dot={false}>
            {item.payerName ?? "Cash patient"}
          </StatusBadge>
          {item.allergies.map((a) => (
            <StatusBadge key={a.id} tone="danger" dot={false}>
              <ShieldAlert aria-hidden className="size-3.5" /> Allergic to {a.substance}
            </StatusBadge>
          ))}
        </div>}
        {rx.overriddenWarnings?.map((w) => (
          <p key={w.warning} className="text-xs text-destructive-foreground">
            Prescriber overrode: {w.warning} Reason: {w.reason}
          </p>
        ))}
        {onHold && rx.hold && (
          <div className="flex items-start gap-1.5 rounded-lg bg-warning-tint px-3 py-2 text-xs text-warning-foreground">
            <PauseCircle aria-hidden className="mt-px size-3.5 shrink-0" />
            <div>
              On hold, query to the prescriber{item.holdBy ? ` by ${item.holdBy}` : ""}: <RichText value={rx.hold.reason} />
            </div>
          </div>
        )}
      </div>
      <div className="flex flex-col gap-2 lg:w-64 lg:items-end">
        <StatusBadge tone={stock.tone}>{stock.label}</StatusBadge>
        {actions && <div className="flex flex-wrap gap-2 lg:justify-end">{actions}</div>}
      </div>
    </li>
  );
}
