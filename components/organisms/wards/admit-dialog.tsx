"use client";

import { useState, type FormEvent } from "react";
import { admissionSchema, admitDirect, admitPatient, getFreeBeds, wardRuleProblem } from "@/lib/data";
import { useSession } from "@/lib/hooks/use-data";
import type { Bed, Patient, Ward } from "@/lib/types";
import { formatNairaWhole } from "@/lib/utils/money";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import { PatientPicker, type PickedPatient } from "../patients/patient-picker";

/**
 * Two ways in:
 *  - "bed": from the ward map, a free bed is chosen; pick the patient.
 *  - "visit": from the consultation, the patient is known; pick a bed that suits them.
 */
export type AdmitTarget = { kind: "bed"; bed: Bed; ward: Ward } | { kind: "visit"; encounterId: string; patient: Patient; facilityId: string; reason: string };

export function AdmitDialog({ target, onClose, onAdmitted }: { target: AdmitTarget | null; onClose: () => void; onAdmitted?: (encounterId: string) => void }) {
  return (
    <Dialog open={target !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl sm:max-w-md">
        {target && <AdmitForm key={target.kind === "bed" ? target.bed.id : target.encounterId} target={target} onClose={onClose} onAdmitted={onAdmitted} />}
      </DialogContent>
    </Dialog>
  );
}

function AdmitForm({ target, onClose, onAdmitted }: { target: AdmitTarget; onClose: () => void; onAdmitted?: (encounterId: string) => void }) {
  const { user } = useSession();
  const [patient, setPatient] = useState<PickedPatient | null>(null);
  const [bedId, setBedId] = useState(target.kind === "bed" ? target.bed.id : "");
  const [reason, setReason] = useState(target.kind === "visit" ? target.reason : "");
  const [errors, setErrors] = useState<{ patientId?: string; bedId?: string; reason?: string; form?: string }>({});

  // From a visit: only offer beds on wards that suit this patient (sex, child or adult)
  const beds = target.kind === "visit" ? getFreeBeds(target.facilityId).filter((b) => !wardRuleProblem(b.ward, target.patient)) : [];
  const bedOptions = beds.map((b) => ({ value: b.bed.id, label: `${b.ward.name}, bed ${b.bed.label} (${formatNairaWhole(b.ward.dailyRateKobo)} a day)` }));

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!user) return;
    const parsed = admissionSchema.safeParse({ patientId: target.kind === "visit" ? target.patient.id : (patient?.id ?? ""), bedId, reason });
    if (!parsed.success) {
      const f = parsed.error.flatten().fieldErrors;
      setErrors({ patientId: f.patientId?.[0], bedId: f.bedId?.[0], reason: f.reason?.[0] });
      return;
    }
    try {
      const encounter =
        target.kind === "visit"
          ? admitPatient(target.encounterId, parsed.data.bedId, parsed.data.reason)
          : admitDirect({ patientId: parsed.data.patientId, bedId: parsed.data.bedId, reason: parsed.data.reason, practitionerId: user.id });
      onClose();
      onAdmitted?.(encounter.id);
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>Admit patient</DialogTitle>
        <DialogDescription>
          {target.kind === "bed"
            ? `${target.ward.name}, bed ${target.bed.label}. Bed charge ${formatNairaWhole(target.ward.dailyRateKobo)} a day goes on the invoice.`
            : "Choose a bed. Only wards that suit the patient (sex, child or adult) are listed."}
        </DialogDescription>
      </DialogHeader>

      {target.kind === "bed" && (
        <FormField id="admit-patient" label="Patient" error={errors.patientId}>
          <PatientPicker value={patient} onChange={setPatient} invalid={!!errors.patientId} />
        </FormField>
      )}
      {target.kind === "visit" && (
        <FormField id="admit-bed" label="Bed" error={errors.bedId} hint={bedOptions.length === 0 ? "No suitable bed is free. Free a bed or refer the patient." : undefined}>
          <ChoiceSelect id="admit-bed" value={bedId} onChange={setBedId} options={bedOptions} placeholder="Choose a free bed" invalid={!!errors.bedId} />
        </FormField>
      )}
      <FormField id="admit-reason" label="Reason for admission" error={errors.reason}>
        <RichTextEditor id="admit-reason" rows={2} value={reason} onValueChange={(v) => setReason(v)} placeholder="For example: severe malaria, needs IV artesunate" aria-invalid={!!errors.reason || undefined} />
      </FormField>

      {errors.form && (
        <p role="alert" className="text-sm font-medium text-destructive-foreground">
          {errors.form}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Admit</Button>
      </DialogFooter>
    </form>
  );
}
