"use client";

import { useState } from "react";
import { Pill } from "lucide-react";
import { cancelPrescription, searchDrugs, type Consultation } from "@/lib/data";
import { useSession } from "@/lib/hooks/use-data";
import { can } from "@/lib/permissions";
import { formatNairaWhole } from "@/lib/utils/money";
import { CodeChip } from "@/components/atoms/code-chip";
import { StatusBadge } from "@/components/atoms/status-badge";
import { CodeSearch } from "@/components/molecules/code-search";
import { EmptyState } from "@/components/molecules/empty-state";
import { PanelCard } from "@/components/molecules/panel-card";
import { Button } from "@/components/ui/button";
import { RichText } from "@/components/ui/rich-text";
import { PrescriptionForm } from "./prescription-form";

const DISPENSE = {
  pending: { label: "Waiting at pharmacy", tone: "warn" },
  "partly-dispensed": { label: "Partly dispensed", tone: "info" },
  dispensed: { label: "Dispensed", tone: "ok" },
} as const;

/** This visit's prescription. Each line goes to the pharmacy queue straight away. */
export function PrescriptionCard({ consultation }: { consultation: Consultation }) {
  const { user } = useSession();
  const [query, setQuery] = useState("");
  const [drugId, setDrugId] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const canPrescribe = consultation.canWrite && !!user && can(user, "prescriptions", "create");

  return (
    <PanelCard title="Prescription" description="Generic names first. Checked against allergies and current medicines.">
      {consultation.prescriptions.length === 0 ? (
        <EmptyState icon={Pill} title="No medicines prescribed" />
      ) : (
        <ul className="divide-y border-t">
          {consultation.prescriptions.map((m) => (
            <li key={m.id} className="flex flex-wrap items-start gap-3 px-5 py-3">
              <CodeChip>{m.medication.code}</CodeChip>
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-medium">
                  {m.genericName} {m.strength} <span className="font-normal text-muted-foreground">{m.form}</span>
                </p>
                <p className="text-muted-foreground">
                  {m.dose}, {m.frequency}, for {m.durationDays} {m.durationDays === 1 ? "day" : "days"} · quantity {m.quantity}
                </p>
                {m.instructions && <RichText value={m.instructions} className="text-xs text-muted-foreground" />}
                {m.overriddenWarnings?.map((o) => (
                  <p key={o.warning} className="mt-1 text-xs text-warning-foreground">
                    Warning overridden: {o.reason}
                  </p>
                ))}
                {m.requestStatus === "on-hold" && m.hold && (
                  <div className="mt-1 rounded-md bg-warning-tint px-2 py-1 text-xs text-warning-foreground">
                    Pharmacist&apos;s question: <RichText value={m.hold.reason} />
                  </div>
                )}
              </div>
              {m.requestStatus === "on-hold" ? (
                <StatusBadge tone="warn">On hold at pharmacy</StatusBadge>
              ) : (
                <StatusBadge tone={DISPENSE[m.dispenseStatus].tone}>{DISPENSE[m.dispenseStatus].label}</StatusBadge>
              )}
              {consultation.canWrite && m.dispenseStatus === "pending" && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    try {
                      cancelPrescription(m.id, "Changed by the doctor during the consultation");
                    } catch (e) {
                      setError((e as Error).message);
                    }
                  }}
                >
                  Remove
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {canPrescribe && (
        <div className="space-y-3 border-t px-5 py-4">
          {drugId ? (
            <PrescriptionForm encounterId={consultation.encounter.id} patientId={consultation.patient.id} facilityId={consultation.encounter.facilityId} drugId={drugId} onDone={() => setDrugId(null)} />
          ) : (
            <CodeSearch
              id="drug-search"
              label="Add a medicine"
              placeholder="Generic or brand name, e.g. amoxicillin or Coartem"
              query={query}
              onQuery={setQuery}
              options={searchDrugs(query, 8).map((d) => ({
                key: d.id,
                code: d.atcCode,
                title: `${d.genericName} ${d.strength}`,
                subtitle: [d.form, d.route, d.brandNames.length ? `Brands: ${d.brandNames.join(", ")}` : ""].filter(Boolean).join(" · "),
                meta: formatNairaWhole(d.priceKobo),
              }))}
              onPick={setDrugId}
            />
          )}
          {error && <p className="text-sm text-destructive-foreground">{error}</p>}
        </div>
      )}
    </PanelCard>
  );
}
