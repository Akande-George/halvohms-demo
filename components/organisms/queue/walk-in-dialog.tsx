"use client";

import { useState, type FormEvent } from "react";
import { getBookingOptions, walkIn } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import { CheckRow } from "@/components/molecules/check-row";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { PatientPicker, type PickedPatient } from "../patients/patient-picker";

/**
 * A patient who arrives without a booking. Creates an appointment now,
 * gives a queue number and opens the visit (the consultation fee goes on the invoice).
 * Front desk posts the patient to a department and they wait for the nurses;
 * only clinical staff may also pick the doctor here.
 */
export function WalkInDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data: options } = useData(() => getBookingOptions(), []);
  const [patient, setPatient] = useState<PickedPatient | null>(null);
  const [departmentId, setDepartmentId] = useState("");
  const [doctorId, setDoctorId] = useState("");
  const [reason, setReason] = useState("");
  const [emergency, setEmergency] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // A departmental front desk has one department: choose it for them
  const chosenDepartment = departmentId || (options?.departments.length === 1 ? options.departments[0].id : "");
  const doctors = (options?.doctors ?? []).filter((d) => !chosenDepartment || d.departmentId === chosenDepartment);

  function close() {
    setPatient(null);
    setDepartmentId("");
    setDoctorId("");
    setReason("");
    setEmergency(false);
    setErrors({});
    onClose();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const next: Record<string, string> = {};
    if (!patient) next.patient = "Find and pick the patient";
    if (!chosenDepartment) next.department = "Choose the department";
    if (reason.trim().length < 3) next.reason = "Say briefly why they came";
    setErrors(next);
    if (Object.keys(next).length > 0 || !options) return;
    try {
      walkIn({
        patientId: patient!.id,
        practitionerId: doctorId || undefined,
        departmentId: chosenDepartment,
        reason: reason.trim(),
        emergency,
      });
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
            <DialogTitle>Add a walk-in patient</DialogTitle>
            <DialogDescription>
              They get the next queue number and wait for the nurses to take vital signs.
              {options?.deskLabel && ` You are at the ${options.deskLabel.toLowerCase()}.`}
            </DialogDescription>
          </DialogHeader>
          <FormField id="patient-search" label="Patient" error={errors.patient}>
            <PatientPicker value={patient} onChange={setPatient} invalid={!!errors.patient} />
          </FormField>
          <FormField id="walkin-department" label="Department" error={errors.department}>
            <ChoiceSelect
              id="walkin-department"
              value={chosenDepartment}
              onChange={(v) => {
                setDepartmentId(v);
                setDoctorId("");
              }}
              invalid={!!errors.department}
              options={(options?.departments ?? []).map((d) => ({ value: d.id, label: d.name }))}
            />
          </FormField>
          {options?.canAssignDoctor && (
            <FormField id="walkin-doctor" label="Doctor" optional>
              <ChoiceSelect id="walkin-doctor" value={doctorId} onChange={setDoctorId} options={doctors.map((d) => ({ value: d.id, label: `${d.name}, ${d.title}` }))} />
            </FormField>
          )}
          <FormField id="walkin-reason" label="Reason for visit" error={errors.reason}>
            <Input id="walkin-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="For example: fever and headache for 2 days" aria-invalid={!!errors.reason || undefined} />
          </FormField>
          <CheckRow id="walkin-emergency" checked={emergency} onChange={setEmergency} label="Emergency" description="Goes to the top of the queue." />
          {errors.form && (
            <Alert variant="destructive">
              <AlertDescription>{errors.form}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button type="submit">Add to queue</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
