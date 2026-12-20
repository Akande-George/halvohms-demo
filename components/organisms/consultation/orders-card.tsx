"use client";

import { useState } from "react";
import { FlaskConical, TestTube } from "lucide-react";
import { IMAGING_TESTS, cancelOrder, orderImaging, orderLabTest, searchLabTests, type Consultation } from "@/lib/data";
import { useSession } from "@/lib/hooks/use-data";
import { can } from "@/lib/permissions";
import { unitLabel } from "@/lib/codes/loinc";
import type { Observation, RequestPriority } from "@/lib/types";
import { formatNairaWhole } from "@/lib/utils/money";
import { CodeChip } from "@/components/atoms/code-chip";
import { ResultFlag } from "@/components/atoms/result-flag";
import { StatusBadge } from "@/components/atoms/status-badge";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { CodeSearch } from "@/components/molecules/code-search";
import { EmptyState } from "@/components/molecules/empty-state";
import { FormField } from "@/components/molecules/form-field";
import { PanelCard } from "@/components/molecules/panel-card";
import { Button } from "@/components/ui/button";
import { PointOfCareDialog } from "@/components/organisms/lab/point-of-care-dialog";
import { ORDER_STAGE } from "../patients/chart/status-labels";

const PRIORITIES = [
  { value: "routine", label: "Routine" },
  { value: "urgent", label: "Urgent" },
  { value: "stat", label: "Immediately (stat)" },
];

/** The result next to its order, e.g. "6.2 g/dL  Low  (preliminary)". */
/** One result with its flag; a panel shows how many results and how many are abnormal. */
function ResultValue({ observations }: { observations: Observation[] }) {
  const o = observations[0];
  if (observations.length > 1) {
    const abnormal = observations.filter((x) => x.interpretation && x.interpretation !== "N");
    const critical = abnormal.some((x) => x.interpretation === "LL" || x.interpretation === "HH");
    return (
      <span className="flex items-center gap-2" title={abnormal.map((x) => `${x.code.display}: ${x.valueQuantity?.value ?? x.valueString}`).join("; ")}>
        <span className="text-sm font-semibold">{observations.length} results</span>
        {abnormal.length > 0 && <StatusBadge tone={critical ? "danger" : "warn"}>{critical ? "Critical" : `${abnormal.length} abnormal`}</StatusBadge>}
        {o.observationStatus !== "final" && <span className="text-xs text-muted-foreground">(not yet signed off)</span>}
      </span>
    );
  }
  const value = o.valueQuantity ? `${o.valueQuantity.value} ${unitLabel(o.valueQuantity.unit)}` : o.valueString;
  return (
    <span className="flex items-center gap-2">
      <span className="font-mono text-sm font-semibold tabular-nums">{value}</span>
      <ResultFlag flag={o.interpretation} />
      {o.observationStatus !== "final" && <span className="text-xs text-muted-foreground">(not yet signed off)</span>}
    </span>
  );
}

/**
 * Lab tests (LOINC) and imaging (CPT, with an accession number for PACS).
 * Each order goes straight to the lab or imaging work list and onto the invoice.
 */
export function OrdersCard({ consultation }: { consultation: Consultation }) {
  const { user } = useSession();
  const [labQuery, setLabQuery] = useState("");
  const [scanQuery, setScanQuery] = useState("");
  const [priority, setPriority] = useState<RequestPriority>("routine");
  const [error, setError] = useState<string>();
  const [quickTest, setQuickTest] = useState(false);
  if (!user) return null;

  const id = consultation.encounter.id;
  const canLab = consultation.canWrite && can(user, "lab-orders", "create");
  const canScan = consultation.canWrite && can(user, "imaging", "create");
  const canQuickTest = consultation.canWrite && can(user, "vitals", "create");
  const scanQ = scanQuery.trim().toLowerCase();

  const run = (action: () => unknown) => {
    try {
      action();
      setError(undefined);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <PanelCard
      title="Tests and scans"
      description="Sent to the lab or imaging work list and added to the invoice"
      action={
        canQuickTest && (
          <Button size="sm" variant="outline" onClick={() => setQuickTest(true)}>
            <TestTube aria-hidden className="size-4" /> Quick test
          </Button>
        )
      }
    >
      {consultation.orders.length === 0 ? (
        <EmptyState icon={FlaskConical} title="Nothing ordered yet" />
      ) : (
        <ul className="divide-y border-t">
          {consultation.orders.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
              <CodeChip>{o.code.code}</CodeChip>
              <span className="min-w-0 flex-1 text-sm">
                <span className="font-medium">{o.code.display}</span>
                <span className="block text-xs text-muted-foreground">
                  {o.category === "imaging" ? `Imaging${o.imaging ? ` · accession ${o.imaging.accessionNumber}` : ""}` : o.pointOfCare ? "Point of care, done at the bedside" : "Laboratory"}
                </span>
              </span>
              {consultation.results[o.id] && <ResultValue observations={consultation.results[o.id]} />}
              {o.priority !== "routine" && <StatusBadge tone="danger">{o.priority === "stat" ? "Stat" : "Urgent"}</StatusBadge>}
              <StatusBadge tone={ORDER_STAGE[o.stage].tone}>{ORDER_STAGE[o.stage].label}</StatusBadge>
              {consultation.canWrite && o.stage === "ordered" && (
                <Button size="sm" variant="ghost" onClick={() => run(() => cancelOrder(o.id, "Cancelled by the doctor during the consultation"))}>
                  Cancel
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {(canLab || canScan) && (
        <div className="grid gap-4 border-t px-5 py-4 md:grid-cols-[10rem_1fr_1fr]">
          <FormField id="order-priority" label="How soon">
            <ChoiceSelect id="order-priority" value={priority} onChange={(v) => setPriority(v as RequestPriority)} options={PRIORITIES} />
          </FormField>
          {canLab && (
            <FormField id="lab-search" label="Order a lab test">
              <CodeSearch
                id="lab-search"
                label="Order a lab test"
                placeholder="e.g. FBC, malaria, HbA1c"
                query={labQuery}
                onQuery={setLabQuery}
                options={searchLabTests(labQuery, 8).map((t) => ({ key: t.id, code: t.loinc, title: t.shortName, subtitle: t.name, meta: formatNairaWhole(t.priceKobo) }))}
                onPick={(testId) => run(() => orderLabTest(id, testId, { priority }))}
              />
            </FormField>
          )}
          {canScan && (
            <FormField id="scan-search" label="Order imaging">
              <CodeSearch
                id="scan-search"
                label="Order imaging"
                placeholder="e.g. chest X-ray, ultrasound"
                query={scanQuery}
                onQuery={setScanQuery}
                options={IMAGING_TESTS.filter((t) => t.name.toLowerCase().includes(scanQ) || t.code.startsWith(scanQ))
                  .slice(0, 8)
                  .map((t) => ({ key: t.id, code: t.code, title: t.name, meta: formatNairaWhole(t.priceKobo) }))}
                onPick={(testId) => run(() => orderImaging(id, testId, { priority }))}
              />
            </FormField>
          )}
          {error && <p className="text-sm text-destructive-foreground md:col-span-3">{error}</p>}
        </div>
      )}
      <PointOfCareDialog target={quickTest ? { encounterId: id, patientName: consultation.name } : null} onClose={() => setQuickTest(false)} />
    </PanelCard>
  );
}
