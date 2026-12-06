"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { searchStockItems, type StockItemOption } from "@/lib/data";
import { koboToNaira } from "@/lib/utils/money";
import { SearchField } from "@/components/molecules/search-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** One line being typed: the item plus the quantity (and cost, for orders) as text. */
export interface DraftLine {
  itemType: "drug" | "item";
  itemId: string;
  name: string;
  unit: string;
  quantity: string;
  unitCostNaira: string;
}

/**
 * Search the catalogue and build a list of items with quantities.
 * `withCost` adds a unit cost box (purchase orders).
 */
export function ItemLinesEditor({ id, lines, onChange, withCost, error }: { id: string; lines: DraftLine[]; onChange: (lines: DraftLine[]) => void; withCost?: boolean; error?: string }) {
  const [query, setQuery] = useState("");
  const taken = new Set(lines.map((l) => l.itemId));
  const matches = searchStockItems(query).filter((o) => !taken.has(o.itemId));

  const add = (o: StockItemOption) => {
    onChange([...lines, { itemType: o.itemType, itemId: o.itemId, name: o.name, unit: o.unit, quantity: "", unitCostNaira: String(koboToNaira(o.unitCostKobo)) }]);
    setQuery("");
  };
  const set = (i: number, patch: Partial<DraftLine>) => onChange(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const remove = (i: number) => onChange(lines.filter((_, j) => j !== i));

  return (
    <fieldset className="space-y-2" aria-describedby={error ? `${id}-error` : undefined}>
      <legend className="mb-1.5 text-sm font-medium">Items</legend>
      <SearchField id={id} value={query} onChange={setQuery} label="Search items to add" placeholder="Type an item or drug name, e.g. gloves" invalid={!!error} />
      {query.trim().length >= 2 && (
        <ul aria-label="Search items: matches" className="max-h-52 overflow-y-auto rounded-xl border bg-card p-1 shadow-soft">
          {matches.length === 0 ? (
            <li className="px-3 py-2 text-sm text-muted-foreground">No items match.</li>
          ) : (
            matches.map((o) => (
              <li key={o.itemId}>
                <button type="button" onClick={() => add(o)} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-muted">
                  <Plus aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1">{o.name}</span>
                  <span className="text-xs text-muted-foreground">{o.unit}</span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}

      {lines.length > 0 && (
        <ul className="divide-y rounded-xl border">
          {lines.map((l, i) => (
            <li key={l.itemId} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
              <span className="min-w-40 flex-1 text-sm font-medium">
                {l.name} <span className="block text-xs font-normal text-muted-foreground">per {l.unit}</span>
              </span>
              <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                Qty
                <Input
                  inputMode="numeric"
                  aria-label={`Quantity of ${l.name}`}
                  className="h-9 w-20 font-mono"
                  value={l.quantity}
                  onChange={(e) => set(i, { quantity: e.target.value })}
                />
              </label>
              {withCost && (
                <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  ₦ each
                  <Input
                    inputMode="decimal"
                    aria-label={`Unit cost of ${l.name} in naira`}
                    className="h-9 w-24 font-mono"
                    value={l.unitCostNaira}
                    onChange={(e) => set(i, { unitCostNaira: e.target.value })}
                  />
                </label>
              )}
              <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove ${l.name}`} onClick={() => remove(i)}>
                <X aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p id={`${id}-error`} className="text-xs font-medium text-destructive-foreground">
          {error}
        </p>
      )}
    </fieldset>
  );
}

/** Turn typed lines into what the zod schemas expect. */
export function toLines(lines: DraftLine[]) {
  return lines.map((l) => ({ itemType: l.itemType, itemId: l.itemId, quantity: l.quantity }));
}

/**
 * Turn zod issues into one message per form field. A problem on one line
 * ("lines", 2, "quantity") is shown under the item list with the item's name.
 */
export function issuesByField(issues: { path: PropertyKey[]; message: string }[], lines: DraftLine[]): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of issues) {
    const [field, index] = issue.path;
    const line = field === "lines" && typeof index === "number" ? lines[index] : undefined;
    errors[String(field)] ??= line ? `${line.name}: ${issue.message}` : issue.message;
  }
  return errors;
}
