"use client";

import { useState, type FormEvent } from "react";
import { Plus, Tags } from "lucide-react";
import { getPriceList, setPriceItemArchived, updatePrice } from "@/lib/data";
import { useData, useSession } from "@/lib/hooks/use-data";
import { can } from "@/lib/permissions";
import type { ChargeCategory, PriceListItem } from "@/lib/types";
import { formatNaira, koboToNaira, nairaToKobo } from "@/lib/utils/money";
import { CodeChip } from "@/components/atoms/code-chip";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { useConfirm } from "@/components/molecules/confirm-provider";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { FormField } from "@/components/molecules/form-field";
import { SearchField } from "@/components/molecules/search-field";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AddPriceDialog, RemovedPrices } from "./price-admin";

export const CATEGORY_LABEL: Record<ChargeCategory, string> = {
  consultation: "Consultation",
  laboratory: "Laboratory",
  imaging: "Imaging",
  drug: "Drugs",
  procedure: "Procedures",
  bed: "Bed and ward",
  registration: "Registration and cards",
  consumable: "Supplies and consumables",
  meals: "Meals and cafeteria",
  ambulance: "Ambulance",
  mortuary: "Mortuary",
  blood: "Blood bank",
  other: "Other",
};
const CATEGORIES = [{ value: "all", label: "All categories" }, ...Object.entries(CATEGORY_LABEL).map(([value, label]) => ({ value, label }))];

/** The facility price list. Admins can change a price; everyone with access can search it. */
export function PriceListPanel({ scope }: { scope: string }) {
  const { user } = useSession();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [editing, setEditing] = useState<PriceListItem | null>(null);
  const [adding, setAdding] = useState(false);
  const { data, error } = useData(
    () => (scope === "all" ? null : getPriceList(scope, { search, category: category === "all" ? undefined : (category as ChargeCategory) })),
    [scope, search, category],
  );
  const canEdit = !!user && can(user, "price-list", "update");

  if (scope === "all") {
    return (
      <Card className="shadow-soft ring-border">
        <EmptyState icon={Tags} title="Choose a facility">
          Each facility has its own prices. Pick one in the facility switcher at the top.
        </EmptyState>
      </Card>
    );
  }
  if (error) return <ErrorState error={error} />;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-3">
        <SearchField value={search} onChange={setSearch} label="Search prices" placeholder="Item name or code" className="w-full max-w-md" />
        <div className="w-56">
          <label htmlFor="price-category" className="sr-only">
            Category
          </label>
          <ChoiceSelect id="price-category" value={category} onChange={setCategory} options={CATEGORIES} />
        </div>
        {canEdit && (
          <Button className="sm:ml-auto" onClick={() => setAdding(true)}>
            <Plus aria-hidden /> Add a service
          </Button>
        )}
      </div>
      <Card className="py-0 shadow-soft ring-border">
        {!data ? null : data.length === 0 ? (
          <EmptyState icon={Tags} title="No prices match" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/60 hover:bg-muted/60">
                <TableHead className="pl-5">Item</TableHead>
                <TableHead className="hidden md:table-cell">Category</TableHead>
                <TableHead className="pr-5 text-right">Price</TableHead>
                {canEdit && <TableHead className="pr-5"><span className="sr-only">Change</span></TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.slice(0, 200).map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="pl-5 whitespace-normal">
                    <span className="block">{p.name}</span>
                    <CodeChip>{p.code}</CodeChip>
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground md:table-cell">{CATEGORY_LABEL[p.category]}</TableCell>
                  <TableCell className="pr-5 text-right font-semibold tabular-nums">{formatNaira(p.priceKobo)}</TableCell>
                  {canEdit && (
                    <TableCell className="pr-5 text-right">
                      <Button size="sm" variant="outline" onClick={() => setEditing(p)}>
                        Edit
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
      {canEdit && <RemovedPrices facilityId={scope} />}
      <PriceDialog item={editing} onClose={() => setEditing(null)} />
      <AddPriceDialog facilityId={scope} open={adding} onClose={() => setAdding(false)} />
    </div>
  );
}

function PriceDialog({ item, onClose }: { item: PriceListItem | null; onClose: () => void }) {
  return (
    <Dialog open={item !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl sm:max-w-sm">{item && <PriceForm key={item.id} item={item} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function PriceForm({ item, onClose }: { item: PriceListItem; onClose: () => void }) {
  const [naira, setNaira] = useState(String(koboToNaira(item.priceKobo)));
  const [error, setError] = useState<string>();
  const confirm = useConfirm();
  async function remove() {
    const ok = await confirm({
      title: `Remove ${item.name}?`,
      description: "It can no longer be charged at this facility. Bills already issued keep it. You can restore it later.",
      confirmLabel: "Remove from list",
      kind: "archive",
    });
    if (!ok) return;
    try {
      setPriceItemArchived(item.id, true);
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    const value = Number(naira.replace(/,/g, ""));
    if (!Number.isFinite(value) || value < 0) return setError("Enter a price in naira, zero or more");
    try {
      updatePrice(item.id, nairaToKobo(value));
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>Change price</DialogTitle>
        <DialogDescription>
          {item.name}. New bills use the new price; bills already issued keep theirs.
        </DialogDescription>
      </DialogHeader>
      <FormField id="price-naira" label="Price (₦)" error={error}>
        <Input id="price-naira" inputMode="decimal" className="h-10" value={naira} onChange={(e) => setNaira(e.target.value.replace(/[^\d.,]/g, ""))} />
      </FormField>
      <DialogFooter className="sm:justify-between">
        {item.category !== "bed" ? (
          <Button type="button" variant="destructive" onClick={remove}>
            Remove from list
          </Button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit">Save price</Button>
        </div>
      </DialogFooter>
    </form>
  );
}
