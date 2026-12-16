"use client";

import { useState, type FormEvent } from "react";
import { ambulanceCallSchema, logAmbulanceCall } from "@/lib/data";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { RichTextEditor } from "@/components/ui/rich-text-editor";

const EMPTY = { source: "", callerName: "", callerPhone: "", address: "", landmark: "", complaint: "", priority: "", casualtyName: "", casualtyGender: "unknown", casualtyAge: "" };
const SOURCES = [
  { value: "112", label: "112 emergency line" },
  { value: "hospital-line", label: "Hospital emergency line" },
  { value: "police", label: "Police or FRSC" },
  { value: "other", label: "Other" },
];
const PRIORITIES = [
  { value: "red", label: "Red: life-threatening (not breathing, unconscious, heavy bleeding)" },
  { value: "amber", label: "Amber: serious, needs hospital soon" },
  { value: "green", label: "Green: minor, stable" },
];
const GENDERS = [
  { value: "unknown", label: "Not known" },
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
];

/** Take down an emergency call: who rang, where, what happened and how urgent. */
export function LogCallDialog({ open, facilityId, onClose }: { open: boolean; facilityId: string; onClose: () => void }) {
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (key: keyof typeof EMPTY) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  function close() {
    setForm(EMPTY);
    setErrors({});
    onClose();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const input = { ...form, source: form.source || undefined, priority: form.priority || undefined };
    const parsed = ambulanceCallSchema.safeParse(input);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      return setErrors(next);
    }
    try {
      logAmbulanceCall(input as never, facilityId);
      close();
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-h-[92svh] overflow-y-auto rounded-2xl sm:max-w-xl">
        <form onSubmit={submit} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>Log an emergency call</DialogTitle>
            <DialogDescription>Take the address and what happened first. You can send an ambulance straight after.</DialogDescription>
          </DialogHeader>
          <FormField id="call-priority" label="How urgent" error={errors.priority}>
            <ChoiceSelect id="call-priority" value={form.priority} onChange={set("priority")} invalid={!!errors.priority} options={PRIORITIES} />
          </FormField>
          <FormField id="call-complaint" label="What happened" error={errors.complaint}>
            <RichTextEditor id="call-complaint" rows={2} value={form.complaint} onValueChange={(v) => set("complaint")(v)} placeholder="For example: man collapsed at the bus stop, breathing but not answering" aria-invalid={!!errors.complaint || undefined} />
          </FormField>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="call-address" label="Address" error={errors.address}>
              <Input id="call-address" value={form.address} onChange={(e) => set("address")(e.target.value)} aria-invalid={!!errors.address || undefined} />
            </FormField>
            <FormField id="call-landmark" label="Landmark" optional>
              <Input id="call-landmark" value={form.landmark} onChange={(e) => set("landmark")(e.target.value)} placeholder="For example: opposite the mosque" />
            </FormField>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <FormField id="call-source" label="Call came from" error={errors.source}>
              <ChoiceSelect id="call-source" value={form.source} onChange={set("source")} invalid={!!errors.source} options={SOURCES} />
            </FormField>
            <FormField id="call-caller" label="Caller's name" error={errors.callerName}>
              <Input id="call-caller" value={form.callerName} onChange={(e) => set("callerName")(e.target.value)} aria-invalid={!!errors.callerName || undefined} />
            </FormField>
            <FormField id="call-phone" label="Caller's phone" error={errors.callerPhone}>
              <Input id="call-phone" type="tel" value={form.callerPhone} onChange={(e) => set("callerPhone")(e.target.value)} aria-invalid={!!errors.callerPhone || undefined} />
            </FormField>
          </div>
          <fieldset className="grid gap-3 rounded-xl border p-3 sm:grid-cols-3">
            <legend className="px-1 text-xs font-medium text-muted-foreground">The casualty, if known</legend>
            <FormField id="call-cas-name" label="Name" optional>
              <Input id="call-cas-name" value={form.casualtyName} onChange={(e) => set("casualtyName")(e.target.value)} />
            </FormField>
            <FormField id="call-cas-gender" label="Gender">
              <ChoiceSelect id="call-cas-gender" value={form.casualtyGender} onChange={set("casualtyGender")} options={GENDERS} />
            </FormField>
            <FormField id="call-cas-age" label="Rough age" optional error={errors.casualtyAge}>
              <Input id="call-cas-age" inputMode="numeric" value={form.casualtyAge} onChange={(e) => set("casualtyAge")(e.target.value)} />
            </FormField>
          </fieldset>
          {errors.form && (
            <Alert variant="destructive">
              <AlertDescription>{errors.form}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button type="submit">Log call</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
