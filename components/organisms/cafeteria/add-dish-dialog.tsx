"use client";

import { useState, type FormEvent } from "react";
import { addMenuItem, DIET_TAGS, MENU_CATEGORIES, menuItemSchema } from "@/lib/data";
import type { DietTag, MenuCategory } from "@/lib/types";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CATEGORY_LABEL, TAG_LABEL } from "./cafeteria-labels";

const EMPTY = { name: "", description: "", category: "" as MenuCategory | "", priceNaira: "", dietTags: [] as DietTag[] };

/** Add a new dish to this cafeteria's menu. */
export function AddDishDialog({ open, facilityId, onClose }: { open: boolean; facilityId: string; onClose: () => void }) {
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const close = () => {
    setForm(EMPTY);
    setErrors({});
    onClose();
  };

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = menuItemSchema.safeParse(form);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      return setErrors(next);
    }
    try {
      addMenuItem(facilityId, parsed.data);
      close();
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="rounded-2xl sm:max-w-lg">
        <form onSubmit={submit} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>Add a dish</DialogTitle>
            <DialogDescription>It goes on the menu as available today.</DialogDescription>
          </DialogHeader>
          <FormField id="dish-name" label="Dish name" error={errors.name}>
            <Input id="dish-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="For example: Ofada rice and ayamase" aria-invalid={!!errors.name || undefined} />
          </FormField>
          <FormField id="dish-desc" label="Short description" optional error={errors.description}>
            <Input id="dish-desc" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="dish-cat" label="Menu section" error={errors.category}>
              <ChoiceSelect id="dish-cat" value={form.category} onChange={(v) => setForm({ ...form, category: v as MenuCategory })} options={MENU_CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABEL[c] }))} invalid={!!errors.category} />
            </FormField>
            <FormField id="dish-price" label="Price (₦)" error={errors.priceNaira}>
              <Input id="dish-price" inputMode="decimal" value={form.priceNaira} onChange={(e) => setForm({ ...form, priceNaira: e.target.value })} placeholder="1500" aria-invalid={!!errors.priceNaira || undefined} />
            </FormField>
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Suits these diets</legend>
            <div className="grid grid-cols-2 gap-2">
              {DIET_TAGS.map((t) => (
                <div key={t} className="flex items-center gap-2">
                  <Checkbox id={`dish-tag-${t}`} checked={form.dietTags.includes(t)} onCheckedChange={(v) => setForm({ ...form, dietTags: v === true ? [...form.dietTags, t] : form.dietTags.filter((x) => x !== t) })} />
                  <Label htmlFor={`dish-tag-${t}`} className="font-normal">
                    {TAG_LABEL[t]}
                  </Label>
                </div>
              ))}
            </div>
          </fieldset>
          {errors.form && (
            <p role="alert" className="rounded-lg bg-destructive-tint px-3 py-2 text-sm text-destructive-foreground">
              {errors.form}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button type="submit">Add to menu</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
