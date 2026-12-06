import Link from "next/link";
import type { ReactNode } from "react";
import { BedDouble, Pill, ShieldAlert, Sparkles, Wrench } from "lucide-react";
import type { BedTile as BedTileData } from "@/lib/data";
import { cn } from "@/lib/utils/cn";

const SEX: Record<string, string> = { male: "M", female: "F", other: "Other", unknown: "" };

/** One bed on the ward map. Occupied beds link to the patient's ward page; free beds can hold an "Admit" button. */
export function BedTile({ tile, action }: { tile: BedTileData; action?: ReactNode }) {
  const { bed, patient } = tile;
  const label = <span className="font-mono text-xs font-semibold text-muted-foreground">{bed.label}</span>;

  if (bed.bedStatus === "occupied" && patient && tile.encounterId) {
    return (
      <Link
        href={`/wards/${tile.encounterId}`}
        className="group flex min-h-28 flex-col gap-1 rounded-xl border border-primary/20 bg-accent/60 p-3 transition-colors hover:border-primary/50 hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
        aria-label={`Bed ${bed.label}: ${patient.name}, day ${tile.day}`}
      >
        <div className="flex items-center justify-between gap-2">
          {label}
          <span className="text-xs text-muted-foreground">Day {tile.day}</span>
        </div>
        <span className="truncate text-sm font-semibold text-foreground group-hover:text-primary">{patient.name}</span>
        <span className="text-xs text-muted-foreground">
          {patient.age} y {SEX[patient.gender]}
        </span>
        {tile.reason && <span className="line-clamp-1 text-xs text-muted-foreground">{tile.reason}</span>}
        <div className="mt-auto flex flex-wrap gap-1 pt-1">
          {patient.hasAllergies && (
            <span className="inline-flex items-center gap-1 rounded-full bg-destructive-tint px-1.5 py-0.5 text-[11px] font-medium text-destructive-foreground">
              <ShieldAlert aria-hidden className="size-3" /> Allergy
            </span>
          )}
          {tile.dosesDue > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-warning-tint px-1.5 py-0.5 text-[11px] font-medium text-warning-foreground">
              <Pill aria-hidden className="size-3" /> {tile.dosesDue} dose{tile.dosesDue > 1 ? "s" : ""} due
            </span>
          )}
        </div>
      </Link>
    );
  }

  const state =
    bed.bedStatus === "cleaning"
      ? { icon: Sparkles, text: "Being cleaned", cls: "border-dashed bg-info-tint/60 text-info-foreground" }
      : bed.bedStatus === "out-of-service"
        ? { icon: Wrench, text: "Out of service", cls: "border-dashed bg-muted text-muted-foreground" }
        : bed.bedStatus === "reserved"
          ? { icon: BedDouble, text: "Reserved", cls: "bg-warning-tint/60 text-warning-foreground" }
          : { icon: BedDouble, text: "Free", cls: "bg-card text-success-foreground" };
  return (
    <div className={cn("flex min-h-28 flex-col gap-1 rounded-xl border p-3", state.cls)}>
      {label}
      <span className="inline-flex items-center gap-1.5 text-sm font-medium">
        <state.icon aria-hidden className="size-4" /> {state.text}
      </span>
      {action && <div className="mt-auto pt-1">{action}</div>}
    </div>
  );
}
