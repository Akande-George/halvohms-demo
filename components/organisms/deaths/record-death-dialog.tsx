"use client";

import { useState, type FormEvent } from "react";
import { Plus, X } from "lucide-react";
import { deathSchema, ICD10_CODES, MANNER_LABEL, PLACE_LABEL, recordDeath } from "@/lib/data";
import { lagosDate } from "@/lib/utils/time";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { RichTextEditor } from "@/components/ui/rich-text-editor";

const CODES = [...ICD10_CODES].sort((a, b) => a.code.localeCompare(b.code)).map((c) => ({ value: c.code, label: `${c.code} ${c.display}` }));
const PLACES = Object.entries(PLACE_LABEL).map(([value, label]) => ({ value, label }));
const MANNERS = Object.entries(MANNER_LABEL).map(([value, label]) => ({ value, label }));
const LINES = ["(a) Immediate cause", "(b) Due to", "(c) Due to", "(d) Underlying cause"];
type Row = { code: string; interval: string };

/** Rows of causes: an ICD-10 code and roughly how long before death it started. */
function CauseRows({ id, rows, labels, addLabel, max, onChange }: { id: string; rows: Row[]; labels: (i: number) => string; addLabel: string; max: number; onChange: (rows: Row[]) => void }) {
  return (
    <div className="space-y-2">
      {rows.map((row, i) => (
        <div key={i} className="grid grid-cols-[minmax(0,1fr)_7rem_auto] items-end gap-2">
          <FormField id={`${id}-${i}`} label={labels(i)}>
            <ChoiceSelect id={`${id}-${i}`} value={row.code} onChange={(code) => onChange(rows.map((r, j) => (j === i ? { ...r, code } : r)))} placeholder="Choose an ICD-10 code" options={CODES} />
          </FormField>
          <FormField id={`${id}-${i}-int`} label="How long">
            <Input id={`${id}-${i}-int`} value={row.interval} onChange={(e) => onChange(rows.map((r, j) => (j === i ? { ...r, interval: e.target.value } : r)))} placeholder="3 days" />
          </FormField>
          <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${labels(i)}`} disabled={rows.length === 1 && id === "cause"} onClick={() => onChange(rows.filter((_, j) => j !== i))}>
            <X aria-hidden />
          </Button>
        </div>
      ))}
      {rows.length < max && (
        <Button type="button" variant="outline" size="sm" onClick={() => onChange([...rows, { code: "", interval: "" }])}>
          <Plus aria-hidden /> {addLabel}
        </Button>
      )}
    </div>
  );
}

/**
 * The doctor certifies a death in the WHO format: Part I is the chain of
 * causes (immediate first, underlying last), Part II other conditions that
 * contributed. Unnatural deaths become coroner cases automatically.
 */
export function RecordDeathDialog({ open, patientId, patientName, encounterId, onClose }: { open: boolean; patientId: string; patientName: string; encounterId?: string; onClose: () => void }) {
  const [date, setDate] = useState(lagosDate());
  const [time, setTime] = useState("");
  const [place, setPlace] = useState("");
  const [manner, setManner] = useState("");
  const [chain, setChain] = useState<Row[]>([{ code: "", interval: "" }]);
  const [contributing, setContributing] = useState<Row[]>([]);
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const unnatural = (manner && manner !== "natural") || place === "brought-in-dead";

  function close() {
    setTime("");
    setPlace("");
    setManner("");
    setChain([{ code: "", interval: "" }]);
    setContributing([]);
    setNotes("");
    setErrors({});
    onClose();
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    const input = {
      patientId,
      encounterId,
      diedDate: date,
      diedTime: time,
      place: place || undefined,
      manner: manner || undefined,
      causeChain: chain.filter((r) => r.code),
      contributing: contributing.filter((r) => r.code),
      notes: notes || undefined,
    };
    const parsed = deathSchema.safeParse(input);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      return setErrors(next);
    }
    try {
      recordDeath(input as never);
      close();
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-h-[92svh] overflow-y-auto rounded-2xl sm:max-w-2xl">
        <form onSubmit={submit} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>Record the death of {patientName}</DialogTitle>
            <DialogDescription>Medical certificate of cause of death (WHO format). Their record is kept. Open visits end, medicines still due are stopped, and a porter is asked to take the body to the mortuary.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-3">
            <FormField id="death-date" label="Date of death" error={errors.diedDate}>
              <Input id="death-date" type="date" max={lagosDate()} value={date} onChange={(e) => setDate(e.target.value)} />
            </FormField>
            <FormField id="death-time" label="Time of death" error={errors.diedTime}>
              <Input id="death-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} aria-invalid={!!errors.diedTime || undefined} />
            </FormField>
            <FormField id="death-place" label="Where" error={errors.place}>
              <ChoiceSelect id="death-place" value={place} onChange={setPlace} invalid={!!errors.place} options={PLACES} />
            </FormField>
          </div>
          <fieldset className="space-y-2 rounded-xl border p-3">
            <legend className="px-1 text-sm font-medium">Part I: the chain of events leading to death</legend>
            <CauseRows id="cause" rows={chain} labels={(i) => LINES[i]} addLabel="Add a cause" max={4} onChange={setChain} />
            {errors.causeChain && <p className="text-sm text-destructive-foreground">{errors.causeChain}</p>}
          </fieldset>
          <fieldset className="space-y-2 rounded-xl border p-3">
            <legend className="px-1 text-sm font-medium">Part II: other conditions that contributed (optional)</legend>
            <CauseRows id="contrib" rows={contributing} labels={(i) => `Condition ${i + 1}`} addLabel="Add a condition" max={4} onChange={setContributing} />
          </fieldset>
          <FormField id="death-manner" label="How the death came about" error={errors.manner}>
            <ChoiceSelect id="death-manner" value={manner} onChange={setManner} invalid={!!errors.manner} options={MANNERS} />
          </FormField>
          {unnatural && (
            <Alert>
              <AlertDescription>This will be a coroner case. Report it to the police. The mortuary holds the body until the police clear it.</AlertDescription>
            </Alert>
          )}
          <FormField id="death-notes" label="Notes" optional>
            <RichTextEditor id="death-notes" rows={2} value={notes} onValueChange={(v) => setNotes(v)} placeholder="For example: family informed at 06:15 by Dr Bello" />
          </FormField>
          {errors.form && (
            <Alert variant="destructive">
              <AlertDescription>{errors.form}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button type="submit" variant="destructive">
              Record death
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
