"use client";

import { useState } from "react";
import { Archive, ArchiveRestore, FlaskConical, Pencil, Plus } from "lucide-react";
import { getLabCatalogue, resultFields, setLabTestArchived, type LabCatalogueRow } from "@/lib/data";
import type { LabTest } from "@/lib/types";
import { useData, useSession } from "@/lib/hooks/use-data";
import { can } from "@/lib/permissions";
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
import { LabTestDialog } from "./lab-test-dialog";

/**
 * Every test the hospital can order: the built-in LOINC list and the tests
 * the hospital added. Senior lab staff can add tests (with one result or
 * several), mark them as point-of-care, edit and archive their own.
 */
export function LabCataloguePanel() {
  const { user } = useSession();
  const { data: rows, error } = useData(() => getLabCatalogue());
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<LabTest | null | undefined>(undefined);
  const [actionError, setActionError] = useState<Error | null>(null);
  const confirm = useConfirm();
  if (!user) return null;
  const canEdit = can(user, "lab-results", "approve");

  const q = query.trim().toLowerCase();
  const shown = rows?.filter((r) => !q || `${r.test.shortName} ${r.test.name} ${r.test.loinc}`.toLowerCase().includes(q));

  async function toggleArchive(row: LabCatalogueRow) {
    const ok = await confirm({
      title: row.archived ? `Bring back ${row.test.shortName}?` : `Archive ${row.test.shortName}?`,
      description: row.archived ? "Doctors can order it again." : "Doctors can no longer order it. Results already entered keep its name and stay on patients' charts.",
      confirmLabel: row.archived ? "Bring back" : "Archive",
    });
    if (!ok) return;
    try {
      setLabTestArchived(row.test.id, !row.archived);
      setActionError(null);
    } catch (e) {
      setActionError(e as Error);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <SearchField id="catalogue-search" label="Search the test catalogue" placeholder="Test name or code" value={query} onChange={setQuery} className="w-full max-w-sm" />
        {canEdit && (
          <Button onClick={() => setEditing(null)}>
            <Plus aria-hidden className="size-4" /> Add a test
          </Button>
        )}
      </div>
      {actionError && <ErrorState error={actionError} />}

      {error ? (
        <ErrorState error={error} />
      ) : !shown ? (
        <div className="space-y-2" aria-busy="true" aria-label="Loading test catalogue">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-14 rounded-xl" />
          ))}
        </div>
      ) : (
        <Card className="py-0 shadow-soft ring-border">
          {shown.length === 0 ? (
            <EmptyState icon={FlaskConical} title={q ? `No test matches "${query}"` : "No tests in the catalogue"} />
          ) : (
            <ul className="divide-y" aria-label="Lab tests">
              {shown.map((row) => (
                <CatalogueRow key={row.test.id} row={row} canEdit={canEdit} onEdit={() => setEditing(row.test)} onToggleArchive={() => toggleArchive(row)} />
              ))}
            </ul>
          )}
        </Card>
      )}

      <LabTestDialog test={editing} onClose={() => setEditing(undefined)} />
    </div>
  );
}

function CatalogueRow({ row, canEdit, onEdit, onToggleArchive }: { row: LabCatalogueRow; canEdit: boolean; onEdit: () => void; onToggleArchive: () => void }) {
  const { test } = row;
  const fields = resultFields(test);
  return (
    <li className={`flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center ${row.archived ? "opacity-60" : ""}`}>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 font-medium">
          {test.shortName}
          <CodeChip>{test.codeSystem === "LOCAL" ? `Local ${test.loinc}` : `LOINC ${test.loinc}`}</CodeChip>
          {test.pointOfCare && <StatusBadge tone="info">Point of care</StatusBadge>}
          {row.custom && <StatusBadge tone="neutral">Added by hospital</StatusBadge>}
          {row.archived && <StatusBadge tone="warn">Archived</StatusBadge>}
        </p>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">
          {test.specimen[0].toUpperCase() + test.specimen.slice(1)} · {fields.length > 1 ? `${fields.length} results: ${fields.map((f) => f.name).join(", ")}` : "1 result"} · ready in {test.turnaroundHours} h
        </p>
      </div>
      <span className="text-sm font-semibold tabular-nums sm:w-28 sm:text-right">{formatNaira(test.priceKobo)}</span>
      {canEdit && row.custom && (
        <div className="flex gap-2 sm:w-52 sm:justify-end">
          {!row.archived && (
            <Button size="sm" variant="outline" onClick={onEdit} aria-label={`Edit ${test.shortName}`}>
              <Pencil aria-hidden className="size-4" /> Edit
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={onToggleArchive} aria-label={`${row.archived ? "Bring back" : "Archive"} ${test.shortName}`}>
            {row.archived ? <ArchiveRestore aria-hidden className="size-4" /> : <Archive aria-hidden className="size-4" />}
            {row.archived ? "Bring back" : "Archive"}
          </Button>
        </div>
      )}
      {canEdit && !row.custom && <span className="text-xs text-muted-foreground sm:w-52 sm:text-right">Built-in</span>}
    </li>
  );
}
