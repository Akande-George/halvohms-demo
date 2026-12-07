"use client";

import { useState, type FormEvent } from "react";
import { Boxes, Plus } from "lucide-react";
import { createSupplyItem, getItemCatalogue, ITEM_CATEGORIES, setSupplyItemArchived, updateSupplyItem } from "@/lib/data";
import { useData, useSession } from "@/lib/hooks/use-data";
import { can } from "@/lib/permissions";
import type { CatalogueItem } from "@/lib/types";
import { formatNaira, koboToNaira } from "@/lib/utils/money";
import { StatusBadge } from "@/components/atoms/status-badge";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";

const CATEGORY_LABEL: Record<CatalogueItem["category"], string> = { consumable: "Consumable", reagent: "Lab reagent", linen: "Linen", equipment: "Equipment", stationery: "Stationery" };

/** The store's item catalogue (everything that is not a drug): add, edit, archive, restore. */
export function ItemCataloguePanel() {
  const { user } = useSession();
  const [search, setSearch] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [editing, setEditing] = useState<CatalogueItem | "new" | null>(null);
  const [actionError, setActionError] = useState<Error | null>(null);
  const confirm = useConfirm();
  const { data, error } = useData(() => getItemCatalogue(search, showArchived), [search, showArchived]);
  const canEdit = !!user && can(user.role, "inventory", "update");

  async function toggle(i: CatalogueItem) {
    const archiving = i.recordStatus === "active";
    if (archiving) {
      const ok = await confirm({ title: `Archive ${i.name}?`, description: "It can no longer be requested or ordered. Stock on the shelf still shows until it is used up. You can restore it later.", confirmLabel: "Archive item", kind: "archive" });
      if (!ok) return;
    }
    try {
      setSupplyItemArchived(i.id, archiving);
      setActionError(null);
    } catch (e) {
      setActionError(e as Error);
    }
  }

  if (error) return <ErrorState error={error} />;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-4">
        <SearchField value={search} onChange={setSearch} label="Search store items" placeholder="Item name or category" className="w-full sm:max-w-md sm:flex-1" />
        <div className="flex items-center gap-2">
          <Switch id="show-archived-items" checked={showArchived} onCheckedChange={setShowArchived} />
          <label htmlFor="show-archived-items" className="text-sm">
            Show archived
          </label>
        </div>
        {canEdit && (
          <Button className="sm:ml-auto" onClick={() => setEditing("new")}>
            <Plus aria-hidden /> Add an item
          </Button>
        )}
      </div>
      {actionError && <ErrorState error={actionError} />}
      <Card className="py-0 shadow-soft ring-border">
        {!data ? (
          <Skeleton className="h-60" aria-busy="true" aria-label="Loading store items" />
        ) : data.length === 0 ? (
          <EmptyState icon={Boxes} title={search ? "No item matches" : "No store items yet"} />
        ) : (
          <ul className="divide-y">
            {data.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                <div className="min-w-0 flex-1">
                  <p className={i.recordStatus === "active" ? "font-medium" : "font-medium text-muted-foreground"}>{i.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {CATEGORY_LABEL[i.category]} · per {i.unit} · {formatNaira(i.unitCostKobo)} cost · reorder at {i.reorderLevel}
                  </p>
                </div>
                {i.recordStatus !== "active" && <StatusBadge tone="neutral">Archived</StatusBadge>}
                {canEdit && (
                  <div className="flex gap-1.5">
                    {i.recordStatus === "active" && (
                      <Button size="sm" variant="outline" onClick={() => setEditing(i)}>
                        Edit
                      </Button>
                    )}
                    <Button size="sm" variant={i.recordStatus === "active" ? "ghost" : "outline"} onClick={() => toggle(i)}>
                      {i.recordStatus === "active" ? "Archive" : "Restore"}
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="rounded-2xl sm:max-w-md">{editing && <ItemForm key={editing === "new" ? "new" : editing.id} item={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}</DialogContent>
      </Dialog>
    </div>
  );
}

function ItemForm({ item, onClose }: { item: CatalogueItem | null; onClose: () => void }) {
  const [form, setForm] = useState({ name: item?.name ?? "", category: item?.category ?? "consumable", unit: item?.unit ?? "", naira: item ? String(koboToNaira(item.unitCostKobo)) : "", reorderLevel: String(item?.reorderLevel ?? 20) });
  const [error, setError] = useState<string>();
  function submit(event: FormEvent) {
    event.preventDefault();
    const input = { ...form, naira: form.naira.replace(/,/g, "") } as unknown as Parameters<typeof createSupplyItem>[0];
    try {
      if (item) updateSupplyItem(item.id, input);
      else createSupplyItem(input);
      onClose();
    } catch (e) {
      const err = e as Error & { issues?: { message: string }[] };
      setError(err.issues?.[0]?.message ?? err.message);
    }
  }
  return (
    <form onSubmit={submit} noValidate className="min-w-0 space-y-4">
      <DialogHeader>
        <DialogTitle>{item ? `Edit ${item.name}` : "Add a store item"}</DialogTitle>
        <DialogDescription>Consumables, reagents, linen, equipment and stationery. Drugs are added in Pharmacy.</DialogDescription>
      </DialogHeader>
      <FormField id="it-name" label="Name">
        <Input id="it-name" className="h-10" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
      </FormField>
      <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
        <FormField id="it-category" label="Category">
          <ChoiceSelect id="it-category" value={form.category} onChange={(v) => setForm({ ...form, category: v as CatalogueItem["category"] })} options={ITEM_CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABEL[c] }))} />
        </FormField>
        <FormField id="it-unit" label="Unit">
          <Input id="it-unit" className="h-10" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} placeholder="e.g. box of 100" />
        </FormField>
        <FormField id="it-cost" label="Cost per unit (₦)">
          <Input id="it-cost" className="h-10" inputMode="decimal" value={form.naira} onChange={(e) => setForm({ ...form, naira: e.target.value })} />
        </FormField>
        <FormField id="it-reorder" label="Reorder level">
          <Input id="it-reorder" className="h-10" inputMode="numeric" value={form.reorderLevel} onChange={(e) => setForm({ ...form, reorderLevel: e.target.value })} />
        </FormField>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive-foreground">
          {error}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">{item ? "Save changes" : "Add item"}</Button>
      </DialogFooter>
    </form>
  );
}
