"use client";

import { useState } from "react";
import { Pill, Plus } from "lucide-react";
import { getDrugCatalogue, setDrugArchived } from "@/lib/data";
import { useData, useSession } from "@/lib/hooks/use-data";
import { can } from "@/lib/permissions";
import type { CatalogueDrug } from "@/lib/types";
import { formatNaira } from "@/lib/utils/money";
import { CodeChip } from "@/components/atoms/code-chip";
import { StatusBadge } from "@/components/atoms/status-badge";
import { useConfirm } from "@/components/molecules/confirm-provider";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { SearchField } from "@/components/molecules/search-field";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DrugFormDialog } from "./drug-form-dialog";

/** The group's drug catalogue: add, edit, archive and restore drugs. */
export function DrugCataloguePanel() {
  const { user } = useSession();
  const [search, setSearch] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [editing, setEditing] = useState<CatalogueDrug | "new" | null>(null);
  const [actionError, setActionError] = useState<Error | null>(null);
  const confirm = useConfirm();
  const { data, error } = useData(() => getDrugCatalogue(search, showArchived), [search, showArchived]);
  const canEdit = !!user && can(user.role, "pharmacy-stock", "update");

  async function toggle(d: CatalogueDrug) {
    const archiving = d.recordStatus === "active";
    if (archiving) {
      const ok = await confirm({
        title: `Archive ${d.genericName} ${d.strength}?`,
        description: "It can no longer be prescribed or ordered. Stock already on the shelf can still be dispensed for old prescriptions, and past records keep its name. You can restore it later.",
        confirmLabel: "Archive drug",
        kind: "archive",
      });
      if (!ok) return;
    }
    try {
      setDrugArchived(d.id, archiving);
      setActionError(null);
    } catch (e) {
      setActionError(e as Error);
    }
  }

  if (error) return <ErrorState error={error} />;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-4">
        <SearchField value={search} onChange={setSearch} label="Search the drug catalogue" placeholder="Generic name, brand or ATC code" className="w-full sm:max-w-md sm:flex-1" />
        <div className="flex items-center gap-2">
          <Switch id="show-archived-drugs" checked={showArchived} onCheckedChange={setShowArchived} />
          <label htmlFor="show-archived-drugs" className="text-sm">
            Show archived
          </label>
        </div>
        {canEdit && (
          <Button className="sm:ml-auto" onClick={() => setEditing("new")}>
            <Plus aria-hidden /> Add a drug
          </Button>
        )}
      </div>
      {actionError && <ErrorState error={actionError} />}
      <Card className="py-0 shadow-soft ring-border">
        {!data ? (
          <Skeleton className="h-72" aria-busy="true" aria-label="Loading the drug catalogue" />
        ) : data.length === 0 ? (
          <EmptyState icon={Pill} title={search ? "No drug matches" : "No drugs in the catalogue"} />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/60 hover:bg-muted/60">
                <TableHead className="pl-5">Drug</TableHead>
                <TableHead className="hidden md:table-cell">ATC</TableHead>
                <TableHead className="hidden text-right sm:table-cell">List price</TableHead>
                {canEdit && (
                  <TableHead className="pr-5">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.slice(0, 200).map((d) => (
                <TableRow key={d.id} className={d.recordStatus !== "active" ? "text-muted-foreground" : undefined}>
                  <TableCell className="pl-5 whitespace-normal">
                    <span className="font-medium">{d.genericName}</span> {d.strength}
                    <span className="block text-xs text-muted-foreground">
                      {d.form} · {d.route} · per {d.unit}
                      {d.controlled && " · controlled"}
                      {d.brandNames.length > 0 && ` · ${d.brandNames.join(", ")}`}
                    </span>
                    {d.recordStatus !== "active" && (
                      <StatusBadge tone="neutral" className="mt-1">
                        Archived
                      </StatusBadge>
                    )}
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    <CodeChip>{d.atcCode}</CodeChip>
                  </TableCell>
                  <TableCell className="hidden text-right tabular-nums sm:table-cell">{formatNaira(d.priceKobo)}</TableCell>
                  {canEdit && (
                    <TableCell className="pr-5 text-right">
                      <div className="flex justify-end gap-1.5">
                        {d.recordStatus === "active" && (
                          <Button size="sm" variant="outline" onClick={() => setEditing(d)}>
                            Edit
                          </Button>
                        )}
                        <Button size="sm" variant={d.recordStatus === "active" ? "ghost" : "outline"} onClick={() => toggle(d)}>
                          {d.recordStatus === "active" ? "Archive" : "Restore"}
                        </Button>
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
      <DrugFormDialog drug={editing} onClose={() => setEditing(null)} />
    </div>
  );
}
