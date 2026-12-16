"use client";

import { useState, type FormEvent } from "react";
import { releaseBody, releaseSchema, type MortuaryRow } from "@/lib/data";
import { formatNaira } from "@/lib/utils/money";
import { richTextToPlain } from "@/lib/utils/rich-text"; // the property list is shown inside one sentence
import { CheckRow } from "@/components/molecules/check-row";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

const EMPTY = { collectorName: "", relationship: "", phone: "", idType: "", idNumber: "", undertaker: "" };
const ID_TYPES = [
  { value: "nin", label: "National identity number (NIN)" },
  { value: "drivers-licence", label: "Driver's licence" },
  { value: "voters-card", label: "Voter's card" },
  { value: "passport", label: "International passport" },
];

/**
 * Release the body to the family. The person collecting shows ID and signs for
 * the body and property. Storage days go on the bill; any unpaid balance is
 * shown as a reminder but does not stop the release.
 */
export function ReleaseBodyDialog({ row, onClose }: { row: MortuaryRow | null; onClose: () => void }) {
  const [form, setForm] = useState(EMPTY);
  const [signed, setSigned] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [owed, setOwed] = useState<number | null>(null);
  const set = (key: keyof typeof EMPTY) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  function close() {
    setForm(EMPTY);
    setSigned(false);
    setErrors({});
    setOwed(null);
    onClose();
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!row) return;
    const input = { ...form, idType: form.idType || undefined, undertaker: form.undertaker || undefined, familySigned: signed };
    const parsed = releaseSchema.safeParse(input);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      return setErrors(next);
    }
    try {
      const result = releaseBody(row.mortuaryCase.id, parsed.data);
      // Show what is still owed before closing, if anything
      if (result.unpaidKobo > 0) setOwed(result.unpaidKobo);
      else close();
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  return (
    <Dialog open={!!row} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-h-[92svh] overflow-y-auto rounded-2xl sm:max-w-lg">
        {owed !== null ? (
          <div className="space-y-4">
            <DialogHeader>
              <DialogTitle>Released</DialogTitle>
              <DialogDescription>{row?.patientName} was released to {form.collectorName}.</DialogDescription>
            </DialogHeader>
            <Alert>
              <AlertDescription>The family still owes {formatNaira(owed)} on the hospital bill. Refer them to the cashier.</AlertDescription>
            </Alert>
            <DialogFooter>
              <Button onClick={close}>Done</Button>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={submit} noValidate className="space-y-4">
            <DialogHeader>
              <DialogTitle>Release {row?.patientName}</DialogTitle>
              <DialogDescription>
                {row && `${row.mortuaryCase.tagNumber}, space ${row.mortuaryCase.space}. ${row.days} day(s) of storage will be charged. Property: ${richTextToPlain(row.mortuaryCase.property).replace(/^•\s*/gm, "").replace(/\s*\n\s*/g, "; ")}.`}
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField id="rel-name" label="Collected by" error={errors.collectorName}>
                <Input id="rel-name" value={form.collectorName} onChange={(e) => set("collectorName")(e.target.value)} aria-invalid={!!errors.collectorName || undefined} />
              </FormField>
              <FormField id="rel-relationship" label="Relationship" error={errors.relationship}>
                <Input id="rel-relationship" value={form.relationship} onChange={(e) => set("relationship")(e.target.value)} placeholder="For example: son" aria-invalid={!!errors.relationship || undefined} />
              </FormField>
              <FormField id="rel-phone" label="Phone" error={errors.phone}>
                <Input id="rel-phone" type="tel" value={form.phone} onChange={(e) => set("phone")(e.target.value)} aria-invalid={!!errors.phone || undefined} />
              </FormField>
              <FormField id="rel-undertaker" label="Undertaker" optional>
                <Input id="rel-undertaker" value={form.undertaker} onChange={(e) => set("undertaker")(e.target.value)} />
              </FormField>
              <FormField id="rel-idtype" label="ID shown" error={errors.idType}>
                <ChoiceSelect id="rel-idtype" value={form.idType} onChange={set("idType")} invalid={!!errors.idType} options={ID_TYPES} />
              </FormField>
              <FormField id="rel-idnumber" label="ID number" error={errors.idNumber}>
                <Input id="rel-idnumber" value={form.idNumber} onChange={(e) => set("idNumber")(e.target.value)} aria-invalid={!!errors.idNumber || undefined} />
              </FormField>
            </div>
            <CheckRow id="rel-signed" checked={signed} onChange={setSigned} label="The family have signed for the body and property" description={errors.familySigned} />
            {errors.form && (
              <Alert variant="destructive">
                <AlertDescription>{errors.form}</AlertDescription>
              </Alert>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={close}>
                Cancel
              </Button>
              <Button type="submit">Release body</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
