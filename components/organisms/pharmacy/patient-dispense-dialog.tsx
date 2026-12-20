"use client";

import { useState, type FormEvent } from "react";
import { ShieldAlert } from "lucide-react";
import { dispense, dispenseSchema, type PharmacyPatientGroup } from "@/lib/data";
import { SummaryList, useConfirm } from "@/components/molecules/confirm-provider";
import { CheckRow } from "@/components/molecules/check-row";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { blockedReason, DispenseLine, mostFor, type LineChoice } from "./dispense-line";

export interface DispenseTarget {
  group: PharmacyPatientGroup;
  /** Prescriptions ticked when the window opens. Leave out to tick everything that can be given. */
  only?: string[];
}

/**
 * Hand over one patient's medicines in one go. Each medicine has a tick box
 * and a quantity; one counselling confirmation covers them all.
 */
export function PatientDispenseDialog({ target, onClose }: { target: DispenseTarget | null; onClose: () => void }) {
  return (
    <Dialog open={target !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl sm:max-w-xl">{target && <DispenseForm key={target.group.key} target={target} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function DispenseForm({ target, onClose }: { target: DispenseTarget; onClose: () => void }) {
  const { group, only } = target;
  const confirm = useConfirm();
  const [choices, setChoices] = useState<Record<string, LineChoice>>(() =>
    Object.fromEntries(
      group.items.map((item) => {
        const id = item.request.id;
        const selected = !blockedReason(item) && (!only || only.includes(id));
        return [id, { selected, quantity: String(mostFor(item)) }];
      }),
    ),
  );
  const [counselled, setCounselled] = useState(false);
  const [errors, setErrors] = useState<{ lines: Record<string, string>; counselled?: string; form?: string }>({ lines: {} });

  const chosen = group.items.filter((item) => choices[item.request.id].selected);
  const givable = group.items.filter((item) => !blockedReason(item));

  /** Check every ticked line before anything is handed over, so a half-done dispense cannot happen. */
  function check(): Record<string, string> {
    const lines: Record<string, string> = {};
    const usedPerDrug = new Map<string, number>();
    for (const item of chosen) {
      const id = item.request.id;
      const parsed = dispenseSchema.shape.quantity.safeParse(choices[id].quantity);
      if (!parsed.success) lines[id] = parsed.error.issues[0].message;
      else if (parsed.data > mostFor(item)) lines[id] = `At most ${mostFor(item)} (${item.remaining} left to give, ${item.inStock} in stock)`;
      else {
        // Two prescriptions for the same drug share one shelf
        const used = (usedPerDrug.get(item.request.drugId) ?? 0) + parsed.data;
        usedPerDrug.set(item.request.drugId, used);
        if (used > item.inStock) lines[id] = `Only ${item.inStock} in stock for both prescriptions of this drug together`;
      }
    }
    return lines;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (chosen.length === 0) return setErrors({ lines: {}, form: "Tick at least one medicine to hand over." });
    const lines = check();
    const next = { lines, counselled: counselled ? undefined : "Confirm you counselled the patient" };
    if (Object.keys(lines).length || next.counselled) {
      setErrors(next);
      const first = Object.keys(lines)[0];
      document.getElementById(first ? `dispense-${first}-qty` : "dispense-counselled")?.focus();
      return;
    }
    const ok = await confirm({
      title: chosen.length === 1 ? "Hand over this medicine?" : `Hand over ${chosen.length} medicines?`,
      description: "The stock is taken from the shelf and each medicine goes on the bill. This cannot be undone.",
      confirmLabel: "Dispense",
      kind: "permanent",
      details: <SummaryList rows={[["Patient", group.patient.name], ...chosen.map((item): [string, string] => [`${item.request.genericName} ${item.request.strength}`, `× ${choices[item.request.id].quantity}`])]} />,
    });
    if (!ok) return;
    const done: string[] = [];
    try {
      for (const item of chosen) {
        dispense(item.request.id, { quantity: Number(choices[item.request.id].quantity), counselled: true });
        done.push(item.request.genericName);
      }
      onClose();
    } catch (e) {
      // Rare (someone else dispensed at the same moment): say what did go through
      setErrors({ lines: {}, form: `${(e as Error).message}${done.length ? ` Already handed over: ${done.join(", ")}.` : ""}` });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>Dispense for {group.patient.name}</DialogTitle>
        <DialogDescription>
          {group.patient.age} y{group.patient.mrn ? ` · ${group.patient.mrn}` : ""} · {group.items.length === 1 ? "1 medicine" : `${group.items.length} medicines`} waiting. Added to the invoice
          {group.payerName ? ` (billed to ${group.payerName})` : ""}.
        </DialogDescription>
      </DialogHeader>

      {group.allergies.length > 0 && (
        <p className="flex items-start gap-1.5 rounded-lg bg-destructive-tint px-3 py-2 text-sm text-destructive-foreground">
          <ShieldAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          Allergies: {group.allergies.map((a) => `${a.substance} (${a.reaction})`).join("; ")}. Check before handing over.
        </p>
      )}

      {givable.length > 1 && (
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            {chosen.length} of {givable.length} ticked
          </span>
          <Button
            type="button"
            variant="link"
            size="xs"
            onClick={() => {
              const all = chosen.length < givable.length;
              setChoices((c) => Object.fromEntries(Object.entries(c).map(([id, v]) => [id, { ...v, selected: all && givable.some((g) => g.request.id === id) }])));
            }}
          >
            {chosen.length < givable.length ? "Tick all" : "Untick all"}
          </Button>
        </div>
      )}

      <ul className="space-y-2" aria-label="Medicines to hand over">
        {group.items.map((item) => (
          <DispenseLine
            key={item.request.id}
            item={item}
            choice={choices[item.request.id]}
            error={errors.lines[item.request.id]}
            onChange={(next) => {
              setChoices((c) => ({ ...c, [item.request.id]: next }));
              setErrors((x) => ({ ...x, form: undefined, lines: { ...x.lines, [item.request.id]: "" } }));
            }}
          />
        ))}
      </ul>

      <div>
        <CheckRow
          id="dispense-counselled"
          checked={counselled}
          onChange={(v) => {
            setCounselled(v);
            setErrors((x) => ({ ...x, counselled: undefined }));
          }}
          label={chosen.length > 1 ? "I explained how and when to take each medicine" : "I explained how and when to take it"}
          description="Dose, timing, how long, common side effects, and what to do if they happen"
        />
        {errors.counselled && <p className="mt-1.5 text-xs font-medium text-destructive-foreground">{errors.counselled}</p>}
      </div>

      {errors.form && (
        <p role="alert" className="text-sm font-medium text-destructive-foreground">
          {errors.form}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={givable.length === 0}>
          {chosen.length > 1 ? `Hand over ${chosen.length} medicines` : "Hand over"}
        </Button>
      </DialogFooter>
    </form>
  );
}
