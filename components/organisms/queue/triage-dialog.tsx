"use client";

import { markTriaged, type QueueCard } from "@/lib/data";
import { VitalsDialog } from "../clinical/vitals-dialog";

/** Triage: record vital signs, then move the patient to "ready for doctor". */
export function TriageDialog({ card, onClose }: { card: QueueCard | null; onClose: () => void }) {
  return (
    <VitalsDialog
      subject={card && { encounterId: card.encounter.id, description: `${card.patient.name}, queue number ${card.appointment.queueNumber}.` }}
      onClose={onClose}
      afterSave={(id) => markTriaged(id)}
      submitLabel="Save and send to doctor"
    />
  );
}
