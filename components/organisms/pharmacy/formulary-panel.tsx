"use client";

import { useState } from "react";
import { BookOpenCheck, Check, X } from "lucide-react";
import { getFormulary, setFormularyCover } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import { formatNaira } from "@/lib/utils/money";
import { cn } from "@/lib/utils/cn";
import { CodeChip } from "@/components/atoms/code-chip";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { SearchField } from "@/components/molecules/search-field";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

/**
 * Drug formularies: what this facility keeps, and which schemes pay for each drug.
 * Admins can add or remove a drug from a scheme's list.
 */
export function FormularyPanel({ scope }: { scope: string }) {
  const [search, setSearch] = useState("");
  const [keptOnly, setKeptOnly] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const { data, error: loadError } = useData(() => (scope === "all" ? null : getFormulary(scope, search)), [scope, search]);

  if (scope === "all") {
    return (
      <Card className="shadow-soft ring-border">
        <EmptyState icon={BookOpenCheck} title="Choose a facility">
          Each facility keeps its own formulary. Pick one in the facility switcher.
        </EmptyState>
      </Card>
    );
  }
  if (loadError) return <ErrorState error={loadError} />;
  const rows = data?.rows.filter((r) => !keptOnly || r.onFacilityFormulary) ?? [];
  const schemes = data?.rows[0]?.schemes ?? [];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-4">
        <SearchField value={search} onChange={setSearch} label="Search the formulary" placeholder="Generic name, brand or ATC code" className="w-full sm:max-w-md sm:flex-1" />
        <div className="flex items-center gap-2">
          <Switch id="kept-only" checked={keptOnly} onCheckedChange={setKeptOnly} />
          <label htmlFor="kept-only" className="text-sm">
            Only drugs kept here
          </label>
        </div>
      </div>
      {error && <ErrorState error={error} />}
      <Card className="py-0 shadow-soft ring-border">
        {!data ? (
          <Skeleton className="h-72" aria-busy="true" aria-label="Loading the formulary" />
        ) : rows.length === 0 ? (
          <EmptyState icon={BookOpenCheck} title={search ? "No drug matches" : "No drugs kept here"} />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/60 hover:bg-muted/60">
                  <TableHead className="pl-5">Drug</TableHead>
                  <TableHead className="hidden md:table-cell">ATC</TableHead>
                  <TableHead className="hidden text-right sm:table-cell">Price</TableHead>
                  <TableHead className="hidden text-right sm:table-cell">In stock</TableHead>
                  {schemes.map((s) => (
                    <TableHead key={s.payerId} className="text-center">
                      {s.code} list
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.drugId}>
                    <TableCell className="pl-5 whitespace-normal">
                      <span className="font-medium">{r.genericName}</span> <span className="text-muted-foreground">{r.strength}</span>
                      <span className="block text-xs text-muted-foreground">
                        {r.form}
                        {r.brandNames.length > 0 && ` · ${r.brandNames.join(", ")}`}
                      </span>
                      {/* On phones the price and stock columns are hidden, so show them here */}
                      <span className="block text-xs text-muted-foreground sm:hidden">
                        {r.listPriceKobo !== undefined ? formatNaira(r.listPriceKobo) : "No price"} · {r.inStock} in stock
                      </span>
                      {!r.onFacilityFormulary && (
                        <StatusBadge tone="warn" className="mt-1">
                          Not kept here
                        </StatusBadge>
                      )}
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <CodeChip>{r.atcCode}</CodeChip>
                    </TableCell>
                    <TableCell className="hidden text-right tabular-nums sm:table-cell">{r.listPriceKobo !== undefined ? formatNaira(r.listPriceKobo) : "None"}</TableCell>
                    <TableCell className={cn("hidden text-right tabular-nums sm:table-cell", r.inStock === 0 && "text-destructive-foreground")}>{r.inStock}</TableCell>
                    {r.schemes.map((s) => (
                      <TableCell key={s.payerId} className="text-center">
                        {data.canEdit ? (
                          <Switch
                            checked={s.covered}
                            aria-label={`${s.code} pays for ${r.genericName}`}
                            onCheckedChange={(on) => {
                              try {
                                setFormularyCover(s.payerId, r.drugId, on);
                                setError(null);
                              } catch (e) {
                                setError(e as Error);
                              }
                            }}
                          />
                        ) : s.covered ? (
                          <Check aria-label="Covered" className="mx-auto size-4 text-success" />
                        ) : (
                          <X aria-label="Not covered" className="mx-auto size-4 text-destructive" />
                        )}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>
    </div>
  );
}
