"use client";

import { useState } from "react";
import { assignDoctor, getBookingOptions, markTriaged, type QueueCard } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { VitalsDialog } from "../clinical/vitals-dialog";

/**
 * Triage: record vital signs, then move the patient to "ready for doctor".
 * Front desk never picks the doctor, so the nurse can assign one here
 * (doctors in the patient's department are listed first).
 */
export function TriageDialog({ card, onClose }: { card: QueueCard | null; onClose: () => void }) {
  const { data: options } = useData(() => (card ? getBookingOptions(card.appointment.facilityId) : null), [card?.encounter.id]);
  const [doctorId, setDoctorId] = useState("");
  const current = card?.encounter.practitionerId ?? "";

  const doctors = [...(options?.doctors ?? [])].sort(
    (a, b) => Number(b.departmentId === card?.encounter.departmentId) - Number(a.departmentId === card?.encounter.departmentId),
  );

  function close() {
    setDoctorId("");
    onClose();
  }

  return (
    <VitalsDialog
      subject={card && { encounterId: card.encounter.id, description: `${card.patient.name}, queue number ${card.appointment.queueNumber}, ${card.departmentName}.` }}
      onClose={close}
      afterSave={(id) => {
        if (doctorId && doctorId !== current) assignDoctor(id, doctorId);
        markTriaged(id);
      }}
      submitLabel="Save and send to doctor"
      extra={
        options?.canAssignDoctor && (
          <FormField id="triage-doctor" label="Doctor" optional>
            <ChoiceSelect
              id="triage-doctor"
              value={doctorId || current}
              onChange={setDoctorId}
              placeholder="Any doctor in the department"
              options={doctors.map((d) => ({ value: d.id, label: `${d.name}, ${d.title}` }))}
            />
          </FormField>
        )
      }
    />
  );
}
