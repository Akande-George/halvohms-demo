"use client";

import { useState, type FormEvent } from "react";
import { recordImmunization, type ScheduleRow } from "@/lib/data";
import { ROUTE_LABEL, SITE_LABEL } from "@/lib/codes/vaccines";
import { richTextToPlain } from "@/lib/utils/rich-text";
import { formatDate, lagosDate } from "@/lib/utils/time";
import { PERMANENT_NOTE, SummaryList, useConfirm } from "@/components/molecules/confirm-provider";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { RichTextEditor } from "@/components/ui/rich-text-editor";

type Mode = "given" | "card" | "not-given";
const MODES: { value: Mode; label: string; hint: string }[] = [
  { value: "given", label: "Given here today", hint: "Enter the batch number and expiry from the vial" },
  { value: "card", label: "Given elsewhere", hint: "Copy it from the child health card" },
  { value: "not-given", label: "Not given today", hint: "Say why, so the next nurse knows" },
];

/** Record one dose from the schedule. The data layer checks it is due and in order. */
export function DoseDialog({ patientId, patientName, row, onClose }: { patientId: string; patientName: string; row: ScheduleRow | null; onClose: () => void }) {
  return (
    <Dialog open={!!row} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto rounded-2xl sm:max-w-lg">{row && <DoseForm patientId={patientId} patientName={patientName} row={row} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function DoseForm({ patientId, patientName, row, onClose }: { patientId: string; patientName: string; row: ScheduleRow; onClose: () => void }) {
  const confirm = useConfirm();
  const [mode, setMode] = useState<Mode>("given");
  const [lotNumber, setLot] = useState("");
  const [expirationDate, setExpiry] = useState("");
  const [cardDate, setCardDate] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const { vaccine } = row;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    const what = mode === "given" ? `Given today, batch ${lotNumber.toUpperCase() || "?"}` : mode === "card" ? `Given on ${cardDate ? formatDate(cardDate) : "?"} (from the card)` : `Not given: ${richTextToPlain(reason)}`; // a one-line summary, so plain text
    const ok = await confirm({
      title: `Record ${row.label}?`,
      description: PERMANENT_NOTE,
      confirmLabel: "Record dose",
      kind: "permanent",
      details: <SummaryList rows={[["Patient", patientName], ["Vaccine", vaccine.name], ["Record", what]]} />,
    });
    if (!ok) return;
    try {
      recordImmunization(patientId, {
        scheduleDoseId: row.dose.id,
        given: mode !== "not-given",
        lotNumber: mode === "given" ? lotNumber : undefined,
        expirationDate: mode === "given" ? expirationDate || undefined : undefined,
        fromCardDate: mode === "card" ? cardDate || undefined : undefined,
        reason: mode === "not-given" ? reason : undefined,
      });
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>{row.label}</DialogTitle>
        <DialogDescription>
          {vaccine.name} · {vaccine.dose}, {ROUTE_LABEL[vaccine.route].toLowerCase()}, {SITE_LABEL[vaccine.site].toLowerCase()}. Due {row.dueDate ? formatDate(row.dueDate) : "after the previous dose"}.
        </DialogDescription>
      </DialogHeader>
      <RadioGroup value={mode} onValueChange={(v) => setMode(v as Mode)} className="gap-2" aria-label="What happened">
        {MODES.map((m) => (
          <Label key={m.value} htmlFor={`dose-${m.value}`} className="flex cursor-pointer items-start gap-3 rounded-lg border bg-card p-3 font-normal has-[[data-state=checked]]:border-primary">
            <RadioGroupItem id={`dose-${m.value}`} value={m.value} className="mt-0.5" />
            <span className="grid gap-0.5">
              <span className="text-sm font-medium">{m.label}</span>
              <span className="text-xs text-muted-foreground">{m.hint}</span>
            </span>
          </Label>
        ))}
      </RadioGroup>
      {mode === "given" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField id="dose-lot" label="Batch (lot) number">
            <Input id="dose-lot" value={lotNumber} onChange={(e) => setLot(e.target.value)} placeholder="For example: PEN4821B" />
          </FormField>
          <FormField id="dose-expiry" label="Vial expiry date">
            <Input id="dose-expiry" type="date" min={lagosDate()} value={expirationDate} onChange={(e) => setExpiry(e.target.value)} />
          </FormField>
        </div>
      )}
      {mode === "card" && (
        <FormField id="dose-card" label="Date on the card">
          <Input id="dose-card" type="date" max={lagosDate()} value={cardDate} onChange={(e) => setCardDate(e.target.value)} />
        </FormField>
      )}
      {mode === "not-given" && (
        <FormField id="dose-reason" label="Reason">
          <RichTextEditor id="dose-reason" rows={2} value={reason} onValueChange={(v) => setReason(v)} placeholder="For example: High fever today. Come back in one week." />
        </FormField>
      )}
      {error && (
        <p role="alert" className="text-sm font-medium text-destructive-foreground">
          {error}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Record dose</Button>
      </DialogFooter>
    </form>
  );
}
