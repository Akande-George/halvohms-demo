"use client";

import { useState } from "react";
import { Handshake, Pencil } from "lucide-react";
import { compareTariffPrices, getTariffDesk, type TariffRow } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import { formatNaira } from "@/lib/utils/money";
import { formatDate } from "@/lib/utils/time";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { CATEGORY_LABEL } from "./price-list-panel";
import { TariffDialog } from "./tariff-dialog";

const SAMPLE_CODES = ["CONS-GP", "CONS-SPEC", "718-7", "32700-7", "drug-al", "SUP-CANNULA-20"];

/** Tariff and scheme management: what each HMO and NHIA has agreed to pay. */
export function TariffsPanel({ scope }: { scope: string }) {
  const { data, error } = useData(() => getTariffDesk(), []);
  const [editing, setEditing] = useState<TariffRow | null>(null);
  const [comparing, setComparing] = useState<string>("pay-nhia");
  const facilityId = scope === "all" ? null : scope;
  const { data: sample = [] } = useData(() => (facilityId ? compareTariffPrices(comparing, facilityId, SAMPLE_CODES) : []), [comparing, facilityId]);

  if (error) return <ErrorState error={error} />;
  if (!data) return <Skeleton className="h-72 rounded-2xl" aria-busy="true" aria-label="Loading tariffs" />;
  if (data.rows.length === 0) {
    return (
      <Card className="shadow-soft ring-border">
        <EmptyState icon={Handshake} title="No HMOs or schemes yet" />
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {data.rows.map((row) => (
          <Card key={row.payerId} className="shadow-soft gap-3 p-4 ring-border">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold">{row.payerName}</p>
                <p className="text-xs text-muted-foreground">{row.tariff ? `${row.tariff.name}, since ${formatDate(row.tariff.effectiveFrom)}` : "No tariff: list prices"}</p>
              </div>
              {data.canEdit && (
                <Button variant="ghost" size="icon" aria-label={`Edit the ${row.payerCode} tariff`} onClick={() => setEditing(row)}>
                  <Pencil aria-hidden />
                </Button>
              )}
            </div>
            {row.tariff && (
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(row.tariff.categoryPercent).map(([c, pct]) => (
                  <StatusBadge key={c} tone="neutral">
                    {CATEGORY_LABEL[c as keyof typeof CATEGORY_LABEL]} {pct}%
                  </StatusBadge>
                ))}
                {row.tariff.overrides.length > 0 && <StatusBadge tone="info">{row.tariff.overrides.length} fixed prices</StatusBadge>}
              </div>
            )}
            <div className="mt-auto flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>{row.tariff && row.tariff.formulary !== "all" ? `Drug list: ${row.drugsCovered} drugs` : "Pays for every drug"}</span>
              <button type="button" className="font-medium text-primary underline-offset-4 hover:underline" onClick={() => setComparing(row.payerId)} aria-pressed={comparing === row.payerId}>
                Compare prices
              </button>
            </div>
          </Card>
        ))}
      </div>

      <Card className="shadow-soft gap-0 p-0 ring-border">
        <div className="border-b px-5 py-3">
          <h2 className="text-sm font-semibold">Common items: list price and {data.rows.find((r) => r.payerId === comparing)?.payerCode} price</h2>
          <p className="text-xs text-muted-foreground">At the facility chosen in the switcher</p>
        </div>
        {!facilityId ? (
          <p className="px-5 py-6 text-sm text-muted-foreground">Choose a facility in the switcher to compare prices.</p>
        ) : (
          <ul className="divide-y">
            {sample.map((s) => (
              <li key={s.code} className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 text-sm">
                <span>{s.name}</span>
                <span className="tabular-nums">
                  {s.tariffKobo !== s.listKobo && (
                    <span className="text-muted-foreground line-through decoration-1">
                      <span className="sr-only">List price </span>
                      {formatNaira(s.listKobo)}
                    </span>
                  )}{" "}
                  <span className="font-medium">
                    {s.tariffKobo !== s.listKobo && <span className="sr-only">, HMO price </span>}
                    {formatNaira(s.tariffKobo)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <TariffDialog row={editing} facilityId={facilityId} onClose={() => setEditing(null)} />
    </div>
  );
}
