import { TriangleAlert } from "lucide-react";
import { unitLabel, type Consultation } from "@/lib/data";
import { VITAL_SHORT_NAMES, VITAL_SIGNS } from "@/lib/codes/loinc";
import type { Observation } from "@/lib/types";
import { formatTime } from "@/lib/utils/time";
import { CodeChip } from "@/components/atoms/code-chip";
import { PanelCard } from "@/components/molecules/panel-card";
import { cn } from "@/lib/utils/cn";

const ALWAYS_SHOWN = [VITAL_SIGNS.respiratoryRate.code, VITAL_SIGNS.spo2.code];

function latestPerSign(vitals: Observation[]): Observation[] {
  const seen = new Set<string>();
  return vitals.filter((o) => (seen.has(o.code.code) ? false : (seen.add(o.code.code), true)));
}

/** What the doctor should keep in view: allergies, today's vital signs, ongoing problems and medicines. */
export function ContextPanel({ consultation }: { consultation: Consultation }) {
  const vitals = latestPerSign(consultation.vitals);
  return (
    <div className="space-y-4">
      <section
        aria-label="Allergies"
        className={cn("rounded-xl border p-4", consultation.allergies.length ? "border-destructive/30 bg-destructive-tint text-destructive-foreground" : "bg-card text-muted-foreground")}
      >
        {consultation.allergies.length === 0 ? (
          <p className="text-sm">No known allergies</p>
        ) : (
          <>
            <p className="flex items-center gap-2 text-sm font-semibold">
              <TriangleAlert aria-hidden className="size-4" /> Allergies
            </p>
            <ul className="mt-1.5 space-y-1 text-sm">
              {consultation.allergies.map((a) => (
                <li key={a.id}>
                  <span className="font-medium">{a.substance}</span>: {a.reaction} ({a.severity})
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <PanelCard title="Vital signs today" description={vitals[0] ? `Taken at ${formatTime(vitals[0].effectiveAt)}` : "Not taken yet"}>
        {vitals.length > 0 && (
          <dl className="divide-y border-t text-sm">
            {vitals.map((o) => {
              const abnormal = o.interpretation && o.interpretation !== "N";
              return (
                <div key={o.id} className="flex justify-between gap-3 px-5 py-2">
                  <dt className="text-muted-foreground">{VITAL_SHORT_NAMES[o.code.code] ?? o.code.display}</dt>
                  <dd className={cn("font-medium tabular-nums", abnormal && "text-warning-foreground", (o.interpretation === "HH" || o.interpretation === "LL") && "text-destructive-foreground")}>
                    {o.valueQuantity?.value} {unitLabel(o.valueQuantity?.unit ?? "")}
                    {abnormal && <span className="ml-1 text-xs">({o.interpretation === "H" || o.interpretation === "HH" ? "high" : o.interpretation === "A" ? "abnormal" : "low"})</span>}
                  </dd>
                </div>
              );
            })}
            {/* Respiration and oxygen level are always listed, so a missing reading stands out */}
            {ALWAYS_SHOWN.filter((code) => !vitals.some((o) => o.code.code === code)).map((code) => (
              <div key={code} className="flex justify-between gap-3 px-5 py-2">
                <dt className="text-muted-foreground">{VITAL_SHORT_NAMES[code]}</dt>
                <dd className="text-muted-foreground">Not taken</dd>
              </div>
            ))}
          </dl>
        )}
      </PanelCard>

      <PanelCard title="Ongoing problems">
        {consultation.history.length === 0 ? (
          <p className="px-5 pb-4 text-sm text-muted-foreground">None recorded</p>
        ) : (
          <ul className="divide-y border-t text-sm">
            {consultation.history.map((c) => (
              <li key={c.id} className="flex items-center gap-2 px-5 py-2">
                <CodeChip>{c.code.code}</CodeChip> {c.code.display}
              </li>
            ))}
          </ul>
        )}
      </PanelCard>

      <PanelCard title="Current medications" description="From earlier visits">
        {consultation.currentMedicines.length === 0 ? (
          <p className="px-5 pb-4 text-sm text-muted-foreground">None</p>
        ) : (
          <ul className="divide-y border-t text-sm">
            {consultation.currentMedicines.map((m) => (
              <li key={m.id} className="px-5 py-2">
                <span className="font-medium">
                  {m.genericName} {m.strength}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {m.dose}, {m.frequency}
                </span>
              </li>
            ))}
          </ul>
        )}
      </PanelCard>
    </div>
  );
}
