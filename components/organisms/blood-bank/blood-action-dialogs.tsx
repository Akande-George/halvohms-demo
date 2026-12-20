"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { SCREEN_TESTS, bloodScreeningSchema, discardBloodUnit, issueBloodUnit, recordBloodScreening, type BloodScreeningInput, type BloodUnitRow } from "@/lib/data";
import { PERMANENT_NOTE, SummaryList, useConfirm } from "@/components/molecules/confirm-provider";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";

type Props = { row: BloodUnitRow | null; onClose: () => void };

/** The frame every blood bank action shares: title, the unit, the form, and its buttons. */
function ActionDialog({ row, onClose, title, description, children }: Props & { title: string; description: string; children: (row: BloodUnitRow) => ReactNode }) {
  return (
    <Dialog open={row !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl sm:max-w-md">
        {row && (
          <>
            <DialogHeader>
              <DialogTitle>
                {title}: {row.unit.unitNumber}
              </DialogTitle>
              <DialogDescription>
                {row.unit.bloodGroup} {row.componentName.toLowerCase()}, {row.unit.volumeMl} mL. {description}
              </DialogDescription>
            </DialogHeader>
            {children(row)}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function FormError({ message }: { message?: string }) {
  return message ? (
    <p role="alert" className="text-sm font-medium text-destructive-foreground">
      {message}
    </p>
  ) : null;
}

/** Record the four infection screens. Any reactive result discards the unit. */
export function ScreeningDialog(props: Props) {
  return (
    <ActionDialog {...props} title="Record screening" description="Every unit is screened before use. A reactive result takes the unit out of use.">
      {(row) => <ScreeningForm key={row.unit.id} row={row} onClose={props.onClose} />}
    </ActionDialog>
  );
}

function ScreeningForm({ row, onClose }: { row: BloodUnitRow; onClose: () => void }) {
  const [values, setValues] = useState<Partial<BloodScreeningInput>>({});
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const confirm = useConfirm();

  async function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = bloodScreeningSchema.safeParse(values);
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
      document.getElementById(`screen-${String(parsed.error.issues[0].path[0])}`)?.focus();
      return;
    }
    const reactive = SCREEN_TESTS.filter((t) => parsed.data[t.key] === "reactive").map((t) => t.label);
    const ok = await confirm({
      title: reactive.length ? "Discard this unit?" : "Put this unit on the shelf?",
      description: reactive.length ? `${PERMANENT_NOTE} The unit is reactive for ${reactive.join(", ")} and will be discarded. Tell the donor through the counselling service.` : "All four screens are non-reactive. The unit becomes available for crossmatch.",
      confirmLabel: reactive.length ? "Discard unit" : "Save screening",
      kind: "permanent",
      details: <SummaryList rows={SCREEN_TESTS.map((t) => [t.label, parsed.data[t.key] === "reactive" ? "Reactive" : "Non-reactive"] as [string, string])} />,
    });
    if (!ok) return;
    try {
      recordBloodScreening(row.unit.id, parsed.data);
      onClose();
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {SCREEN_TESTS.map((t) => (
        <fieldset key={t.key} className="space-y-1.5">
          <legend className="text-sm font-medium">{t.label}</legend>
          <RadioGroup
            id={`screen-${t.key}`}
            aria-label={t.label}
            className="flex gap-5"
            value={values[t.key] ?? ""}
            onValueChange={(v) => {
              setValues((x) => ({ ...x, [t.key]: v }));
              setErrors((x) => ({ ...x, [t.key]: undefined }));
            }}
            aria-invalid={!!errors[t.key] || undefined}
          >
            {(["non-reactive", "reactive"] as const).map((v) => (
              <div key={v} className="flex items-center gap-2">
                <RadioGroupItem id={`screen-${t.key}-${v}`} value={v} />
                <Label htmlFor={`screen-${t.key}-${v}`} className="font-normal">
                  {v === "reactive" ? "Reactive" : "Non-reactive"}
                </Label>
              </div>
            ))}
          </RadioGroup>
          {errors[t.key] && <p className="text-xs font-medium text-destructive-foreground">{errors[t.key]}</p>}
        </fieldset>
      ))}
      <FormError message={errors.form} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Save screening</Button>
      </DialogFooter>
    </form>
  );
}

/** Hand a crossmatched unit to the nurse or porter who came for it. It goes on the patient's bill. */
export function IssueDialog(props: Props) {
  return (
    <ActionDialog {...props} title="Issue blood" description="Check the bag label against the request form and the patient's name before you hand it over.">
      {(row) => <IssueForm key={row.unit.id} row={row} onClose={props.onClose} />}
    </ActionDialog>
  );
}

function IssueForm({ row, onClose }: { row: BloodUnitRow; onClose: () => void }) {
  const [collectedBy, setCollectedBy] = useState("");
  const [error, setError] = useState<string>();
  const confirm = useConfirm();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (collectedBy.trim().length < 3) {
      setError("Enter the name and ward of the person collecting the blood");
      document.getElementById("issue-collected-by")?.focus();
      return;
    }
    const ok = await confirm({
      title: "Issue this unit?",
      description: `${PERMANENT_NOTE} The unit is charged to the patient's bill. Start the transfusion within 30 minutes of leaving the blood bank.`,
      confirmLabel: "Issue blood",
      kind: "permanent",
      details: <SummaryList rows={[["Unit", `${row.unit.unitNumber}, ${row.unit.bloodGroup} ${row.componentName.toLowerCase()}`], ["Patient", `${row.patient?.name ?? ""}${row.patient?.mrn ? ` (${row.patient.mrn})` : ""}`], ["Collected by", collectedBy.trim()]]} />,
    });
    if (!ok) return;
    try {
      issueBloodUnit(row.unit.id, collectedBy);
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <p className="rounded-xl bg-muted/50 px-3 py-2 text-sm">
        For <span className="font-semibold">{row.patient?.name}</span> {row.patient?.mrn && <span className="text-muted-foreground">({row.patient.mrn})</span>}
      </p>
      <FormField id="issue-collected-by" label="Collected by" hint="Name and ward, e.g. Nurse Eze, female medical ward" error={error}>
        <Input id="issue-collected-by" value={collectedBy} onChange={(e) => setCollectedBy(e.target.value)} aria-invalid={!!error || undefined} />
      </FormField>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Issue blood</Button>
      </DialogFooter>
    </form>
  );
}

const DISCARD_REASONS = ["Expired on the shelf", "Bag damaged or leaking", "Cold chain broken (fridge too warm)", "Returned from the ward after 30 minutes", "Clots or discolouration seen"];

/** Take a unit out of use with a reason. The record is kept. */
export function DiscardDialog(props: Props) {
  return (
    <ActionDialog {...props} title="Discard unit" description="The unit is taken out of use. Its record is kept.">
      {(row) => <DiscardForm key={row.unit.id} row={row} onClose={props.onClose} />}
    </ActionDialog>
  );
}

function DiscardForm({ row, onClose }: { row: BloodUnitRow; onClose: () => void }) {
  const [reason, setReason] = useState(row.expired ? DISCARD_REASONS[0] : "");
  const [error, setError] = useState<string>();
  const confirm = useConfirm();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (reason.trim().length < 5) {
      setError("Give the reason (at least 5 characters)");
      document.getElementById("discard-reason")?.focus();
      return;
    }
    const ok = await confirm({ title: "Discard this unit?", description: PERMANENT_NOTE, confirmLabel: "Discard unit", kind: "permanent", details: <SummaryList rows={[["Unit", row.unit.unitNumber], ["Reason", reason.trim()]]} /> });
    if (!ok) return;
    try {
      discardBloodUnit(row.unit.id, reason);
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Common reasons">
        {DISCARD_REASONS.map((r) => (
          <Button key={r} type="button" size="sm" variant={reason === r ? "default" : "outline"} aria-pressed={reason === r} onClick={() => setReason(r)}>
            {r}
          </Button>
        ))}
      </div>
      <FormField id="discard-reason" label="Reason" error={error}>
        <Textarea id="discard-reason" rows={2} maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} aria-invalid={!!error || undefined} />
      </FormField>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" variant="destructive">
          Discard unit
        </Button>
      </DialogFooter>
    </form>
  );
}
