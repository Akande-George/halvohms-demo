"use client";

import { useState } from "react";
import { getDeathRecordForPatient, MANNER_LABEL, underlyingCause } from "@/lib/data";
import { can } from "@/lib/permissions";
import { useData, useSession } from "@/lib/hooks/use-data";
import type { Patient } from "@/lib/types";
import { formatDateTime } from "@/lib/utils/time";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { RecordDeathDialog } from "./record-death-dialog";

/**
 * Under the patient banner: a notice once a death is recorded (with the
 * certificate for staff who may see it), or a "Record death" button for doctors.
 */
export function DeathPanel({ patient, encounterId, limitedView }: { patient: Patient; encounterId?: string; limitedView: boolean }) {
  const { user } = useSession();
  const [recording, setRecording] = useState(false);
  const canView = !!user && can(user.role, "death-records", "view");
  const { data: record } = useData(() => (canView && patient.deceased ? getDeathRecordForPatient(patient.id) : null), [canView, patient.id, patient.deceased?.deathRecordId]);
  if (!user || limitedView) return null;

  if (patient.deceased) {
    return (
      <Alert className="mt-4">
        <AlertTitle>Died {formatDateTime(patient.deceased.at)}</AlertTitle>
        <AlertDescription>
          {record
            ? `${underlyingCause(record)} · ${MANNER_LABEL[record.manner]} · certificate ${record.certificateNumber}${record.coronerCase ? " · coroner case" : ""}${record.countersigned ? "" : " · waiting for the Medical Director to countersign"}`
            : "This record is kept. No new care can be booked."}
        </AlertDescription>
      </Alert>
    );
  }
  if (!can(user.role, "death-records", "create")) return null;
  const name = `${patient.name.given} ${patient.name.family}`;
  return (
    <div className="mt-3 flex justify-end">
      <Button variant="outline" size="sm" className="text-destructive-foreground" onClick={() => setRecording(true)}>
        Record death
      </Button>
      <RecordDeathDialog open={recording} patientId={patient.id} patientName={name} encounterId={encounterId} onClose={() => setRecording(false)} />
    </div>
  );
}
