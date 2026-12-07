"use client";

import { useState, type FormEvent } from "react";
import { acceptReferral, bookAppointment, bookAppointmentSchema, getBookingOptions } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import { lagosDate, lagosToIso } from "@/lib/utils/time";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { PatientPicker, type PickedPatient } from "../patients/patient-picker";

/** Pre-filled values, e.g. when booking a referred patient. */
export interface BookingPreset {
  patient: PickedPatient;
  reason: string;
  referralId?: string;
}

const LENGTHS = [
  { value: "15", label: "15 minutes" },
  { value: "30", label: "30 minutes" },
  { value: "45", label: "45 minutes" },
  { value: "60", label: "1 hour" },
];

/** The next quarter hour from now in Lagos, e.g. "10:45". */
function nextSlot(): string {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date()).split(":");
  let minutes = Number(parts[0]) * 60 + Number(parts[1]);
  minutes = Math.min(Math.ceil((minutes + 1) / 15) * 15, 23 * 60 + 45);
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/**
 * Book an appointment in a department. Front desk books to the department
 * only (a departmental desk to its own department); clinical staff may also
 * pick the doctor. The data layer refuses times in the past and
 * double-booking the same doctor.
 */
export function BookDialog({ open, date, preset, onClose }: { open: boolean; date: string; preset?: BookingPreset; onClose: () => void }) {
  const { data: options } = useData(() => getBookingOptions(), []);
  const [patient, setPatient] = useState<PickedPatient | null>(preset?.patient ?? null);
  const [departmentId, setDepartmentId] = useState("");
  const [doctorId, setDoctorId] = useState("");
  const [day, setDay] = useState(date);
  const [time, setTime] = useState(date === lagosDate() ? nextSlot() : "09:00");
  const [minutes, setMinutes] = useState("15");
  const [reason, setReason] = useState(preset?.reason ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});

  const doctors = (options?.doctors ?? []).filter((d) => !departmentId || d.departmentId === departmentId);
  // A departmental front desk has one department: choose it for them
  const onlyDepartment = options?.departments.length === 1 ? options.departments[0].id : "";
  const chosenDepartment = departmentId || onlyDepartment;

  function submit(event: FormEvent) {
    event.preventDefault();
    const doctor = options?.doctors.find((d) => d.id === doctorId);
    const result = bookAppointmentSchema.safeParse({
      patientId: patient?.id ?? "",
      practitionerId: doctorId || undefined,
      departmentId: chosenDepartment || doctor?.departmentId || "",
      start: day && time ? lagosToIso(day, time) : "",
      minutes: Number(minutes),
      reason,
    });
    if (!result.success) {
      const fields = result.error.flatten().fieldErrors;
      setErrors({
        patient: fields.patientId?.[0] ? "Find and pick the patient" : "",
        department: fields.departmentId?.[0] ? "Choose the department" : "",
        when: fields.start?.[0] ? "Choose a date and time" : "",
        reason: fields.reason?.[0] ?? "",
      });
      return;
    }
    try {
      bookAppointment(result.data);
      if (preset?.referralId) acceptReferral(preset.referralId);
      onClose();
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto rounded-2xl sm:max-w-lg">
        <form onSubmit={submit} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>Book an appointment</DialogTitle>
            <DialogDescription>
              {preset?.referralId ? "Booking a referred patient also marks the referral as received." : "Times are Lagos time."}
              {options && !options.canAssignDoctor && " On the day, the patient goes to the nurses and a doctor is assigned there."}
            </DialogDescription>
          </DialogHeader>
          <FormField id="patient-search" label="Patient" error={errors.patient || undefined}>
            <PatientPicker value={patient} onChange={setPatient} invalid={!!errors.patient} />
          </FormField>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="book-department" label="Department" error={errors.department || undefined}>
              <ChoiceSelect
                id="book-department"
                value={chosenDepartment}
                invalid={!!errors.department}
                onChange={(v) => {
                  setDepartmentId(v);
                  setDoctorId("");
                }}
                options={(options?.departments ?? []).map((d) => ({ value: d.id, label: d.name }))}
              />
            </FormField>
            {options?.canAssignDoctor && (
              <FormField id="book-doctor" label="Doctor" optional>
                <ChoiceSelect id="book-doctor" value={doctorId} onChange={setDoctorId} options={doctors.map((d) => ({ value: d.id, label: `${d.name}, ${d.title}` }))} />
              </FormField>
            )}
            <FormField id="book-date" label="Date" error={errors.when || undefined}>
              <Input id="book-date" type="date" min={lagosDate()} value={day} onChange={(e) => setDay(e.target.value)} />
            </FormField>
            <FormField id="book-time" label="Time">
              <Input id="book-time" type="time" step={900} value={time} onChange={(e) => setTime(e.target.value)} />
            </FormField>
            <FormField id="book-length" label="Length">
              <ChoiceSelect id="book-length" value={minutes} onChange={setMinutes} options={LENGTHS} />
            </FormField>
          </div>
          <FormField id="book-reason" label="Reason" error={errors.reason || undefined}>
            <Input id="book-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="For example: blood pressure review" aria-invalid={!!errors.reason || undefined} />
          </FormField>
          {errors.form && (
            <Alert variant="destructive">
              <AlertDescription>{errors.form}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit">Book appointment</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
