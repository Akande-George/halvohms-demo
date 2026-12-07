"use client";

import { useState } from "react";
import { Archive, PencilLine, Plus, UtensilsCrossed } from "lucide-react";
import { archiveMenuItem, CATEGORY_ORDER, setMenuItemAvailable, type CafeteriaDesk } from "@/lib/data";
import type { MenuItem } from "@/lib/types";
import { cn } from "@/lib/utils/cn";
import { formatNaira } from "@/lib/utils/money";
import { StatusBadge } from "@/components/atoms/status-badge";
import { useConfirm } from "@/components/molecules/confirm-provider";
import { EmptyState } from "@/components/molecules/empty-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { AddDishDialog } from "./add-dish-dialog";
import { CATEGORY_LABEL, TAG_LABEL } from "./cafeteria-labels";
import { PriceDialog } from "./price-dialog";

/** Today's menu by section. The kitchen marks dishes sold out; the manager changes prices. */
export function MenuPanel({ desk }: { desk: CafeteriaDesk }) {
  const confirm = useConfirm();
  const [adding, setAdding] = useState(false);
  const [pricing, setPricing] = useState<MenuItem | null>(null);
  const [error, setError] = useState("");
  const run = (fn: () => void) => {
    setError("");
    try {
      fn();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {desk.menu.filter((m) => m.available).length} of {desk.menu.length} dishes available today. Prices in naira.
        </p>
        {desk.can.manage && (
          <Button onClick={() => setAdding(true)}>
            <Plus aria-hidden /> Add a dish
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="rounded-lg bg-destructive-tint px-3 py-2 text-sm text-destructive-foreground">
          {error}
        </p>
      )}
      {desk.menu.length === 0 ? (
        <Card className="shadow-soft ring-border">
          <EmptyState icon={UtensilsCrossed} title="No dishes on the menu yet">
            {desk.can.manage ? "Add the first dish with the button above." : "The catering team has not set up the menu."}
          </EmptyState>
        </Card>
      ) : (
        CATEGORY_ORDER.map((category) => {
          const dishes = desk.menu.filter((m) => m.category === category);
          if (dishes.length === 0) return null;
          return (
            <section key={category} aria-labelledby={`menu-${category}`}>
              <h2 id={`menu-${category}`} className="mb-2 text-sm font-semibold tracking-wide text-muted-foreground uppercase">
                {CATEGORY_LABEL[category]}
              </h2>
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {dishes.map((dish) => (
                  <li key={dish.id}>
                    <Card className={cn("shadow-soft h-full gap-2 p-4 ring-border", !dish.available && "bg-muted")}>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className={cn("font-medium", !dish.available && "text-muted-foreground")}>{dish.name}</h3>
                          {dish.description && <p className="text-sm text-muted-foreground">{dish.description}</p>}
                        </div>
                        <span className="shrink-0 font-semibold tabular-nums">{formatNaira(dish.priceKobo)}</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {!dish.available && <StatusBadge tone="danger">Sold out today</StatusBadge>}
                        {dish.dietTags.map((t) => (
                          <StatusBadge key={t} tone="ok">
                            {TAG_LABEL[t]}
                          </StatusBadge>
                        ))}
                      </div>
                      {(desk.can.manage || desk.can.approve) && (
                        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                          {desk.can.manage && (
                            <div className="flex items-center gap-2">
                              <Switch id={`avail-${dish.id}`} checked={dish.available} onCheckedChange={(v) => run(() => setMenuItemAvailable(dish.id, v))} />
                              <Label htmlFor={`avail-${dish.id}`} className="font-normal">
                                Available today
                              </Label>
                            </div>
                          )}
                          {desk.can.approve && (
                            <div className="flex gap-1">
                              <Button variant="ghost" size="sm" onClick={() => setPricing(dish)}>
                                <PencilLine aria-hidden /> Price
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                aria-label={`Take ${dish.name} off the menu`}
                                onClick={async () => {
                                  const ok = await confirm({ title: `Take ${dish.name} off the menu?`, description: "It stays in the records, so past sales still show it, but it can no longer be sold.", confirmLabel: "Take off the menu", kind: "archive" });
                                  if (ok) run(() => archiveMenuItem(dish.id));
                                }}
                              >
                                <Archive aria-hidden />
                              </Button>
                            </div>
                          )}
                        </div>
                      )}
                    </Card>
                  </li>
                ))}
              </ul>
            </section>
          );
        })
      )}
      <AddDishDialog open={adding} facilityId={desk.facility.id} onClose={() => setAdding(false)} />
      <PriceDialog dish={pricing} onClose={() => setPricing(null)} />
    </div>
  );
}
