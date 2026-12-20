"use client";

/** Dashboard lists for clinical and diagnostic roles. Each reads only what the role may see. */
import type { FacilityScope } from "@/lib/types";
import { getImagingQueue, getInpatients, getLabQueue, getPatientLabel, getPharmacyQueueByPatient, getQueue, getTheatreSchedule, mrnAt, patientName } from "@/lib/data";
import { findProcedure } from "@/lib/codes/procedures";
import { useState } from "react";
import { can } from "@/lib/permissions";
import { useData, useSession } from "@/lib/hooks/use-data";
import { richTextToPlain } from "@/lib/utils/rich-text";
import { formatDateTime, formatTime, lagosDate } from "@/lib/utils/time";
import { CodeChip } from "@/components/atoms/code-chip";
import { StatusBadge, type Tone } from "@/components/atoms/status-badge";
import { PatientDispenseDialog, type DispenseTarget } from "@/components/organisms/pharmacy/patient-dispense-dialog";
import { ListPanel } from "./list-panel";

const LIMIT = 6;

const QUEUE_STATUS: Record<string, { label: string; tone: Tone }> = {
  arrived: { label: "Waiting for triage", tone: "warn" },
  triaged: { label: "Ready for doctor", tone: "brand" },
  "in-progress": { label: "With doctor", tone: "ok" },
  planned: { label: "Planned", tone: "neutral" },
};

export function QueuePanel({ scope }: { scope: FacilityScope }) {
  const { data, error } = useData(() => getQueue({ scope }), [scope]);
  const rows = data?.slice(0, LIMIT).map(({ appointment, encounter, patient, waitingMinutes }) => ({
    id: appointment.id,
    time: formatTime(appointment.start),
    primary: (
      <span className="flex items-center gap-2">
        <span className="font-mono text-xs text-faint-foreground">#{appointment.queueNumber}</span>
        <span className="font-medium">{patientName(patient)}</span>
        {encounter.class === "EMER" && <StatusBadge tone="danger">Emergency</StatusBadge>}
      </span>
    ),
    secondary: (
      <>
        <CodeChip>{mrnAt(patient, encounter.facilityId)}</CodeChip> {encounter.reason} · waiting {waitingMinutes} min
      </>
    ),
    aside: <StatusBadge tone={QUEUE_STATUS[encounter.encounterStatus]?.tone ?? "neutral"}>{QUEUE_STATUS[encounter.encounterStatus]?.label ?? encounter.encounterStatus}</StatusBadge>,
  }));
  return <ListPanel title="Today's queue" description="Emergencies first, then by queue number" rows={rows} error={error} empty="Nobody is waiting" more={(data?.length ?? 0) - LIMIT} viewAll={{ href: "/queue", label: "Open queue" }} />;
}

const PRIORITY_TONE: Record<string, Tone> = { stat: "danger", urgent: "warn", routine: "neutral" };

export function OrdersPanel({ scope, category }: { scope: FacilityScope; category: "laboratory" | "imaging" }) {
  const { data, error } = useData(() => (category === "laboratory" ? getLabQueue({ scope }) : getImagingQueue({ scope })), [scope, category]);
  const rows = data?.slice(0, LIMIT).map((r) => {
    const p = getPatientLabel(r.patientId, r.facilityId);
    return {
      id: r.id,
      primary: <span className="font-medium">{r.code.display}</span>,
      secondary: (
        <>
          {p.name} <CodeChip>{p.mrn}</CodeChip> · ordered {formatDateTime(r.requestedAt)}
        </>
      ),
      aside: (
        <span className="flex gap-1.5">
          {r.priority !== "routine" && <StatusBadge tone={PRIORITY_TONE[r.priority]}>{r.priority === "stat" ? "STAT" : "Urgent"}</StatusBadge>}
          <StatusBadge>{r.stage.replace("-", " ")}</StatusBadge>
        </span>
      ),
    };
  });
  return (
    <ListPanel
      title={category === "laboratory" ? "Lab work list" : "Imaging work list"}
      description="Most urgent first"
      rows={rows}
      error={error}
      empty="Nothing waiting"
      more={(data?.length ?? 0) - LIMIT}
    />
  );
}

export function PrescriptionsPanel({ scope }: { scope: FacilityScope }) {
  const { user } = useSession();
  const { data, error } = useData(() => getPharmacyQueueByPatient(scope), [scope]);
  // Clicking a patient opens the dispense window right here, with all their medicines
  const [dispensing, setDispensing] = useState<DispenseTarget | null>(null);
  const canDispense = !!user && can(user, "dispensing", "create");
  const rows = data?.slice(0, LIMIT).map((group) => {
    const short = group.items.filter((i) => i.inStock < i.remaining).length;
    const onHold = group.items.every((i) => i.request.requestStatus === "on-hold");
    return {
      id: group.key,
      primary: <span className="font-medium">{group.patient.name}</span>,
      secondary: group.items.map((i) => `${i.request.genericName} ${i.request.strength}`).join(", "),
      aside: onHold ? (
        <StatusBadge tone="warn">On hold</StatusBadge>
      ) : short > 0 ? (
        <StatusBadge tone="danger">{short === 1 ? "1 short of stock" : `${short} short of stock`}</StatusBadge>
      ) : (
        <StatusBadge tone="brand">{group.items.length === 1 ? "1 medicine" : `${group.items.length} medicines`}</StatusBadge>
      ),
      onClick: canDispense ? () => setDispensing({ group }) : undefined,
      actionLabel: canDispense ? `Dispense for ${group.patient.name}` : undefined,
    };
  });
  return (
    <>
      <ListPanel
        title="Prescriptions waiting"
        description="Longest wait first. Select a patient to dispense."
        rows={rows}
        error={error}
        empty="All prescriptions dispensed"
        more={(data?.length ?? 0) - LIMIT}
        viewAll={{ href: "/pharmacy", label: "Open pharmacy" }}
      />
      <PatientDispenseDialog target={dispensing} onClose={() => setDispensing(null)} />
    </>
  );
}

export function InpatientsPanel({ scope }: { scope: FacilityScope }) {
  const { data, error } = useData(() => getInpatients(scope), [scope]);
  const rows = data?.slice(0, LIMIT).map((e) => {
    const p = getPatientLabel(e.patientId, e.facilityId);
    return {
      id: e.id,
      primary: <span className="font-medium">{p.name}</span>,
      secondary: e.hospitalisation ? richTextToPlain(e.hospitalisation.admissionReason) : undefined, // one line under the name
      aside: <span className="text-xs text-muted-foreground">since {formatDateTime(e.hospitalisation?.admittedAt)}</span>,
    };
  });
  return <ListPanel title="Admitted patients" rows={rows} error={error} empty="No patients admitted" more={(data?.length ?? 0) - LIMIT} />;
}

export function TheatrePanel({ scope }: { scope: FacilityScope }) {
  const today = lagosDate();
  const { data, error } = useData(() => getTheatreSchedule({ scope }).filter((b) => b.scheduledStart.slice(0, 10) >= today && b.bookingStatus !== "cancelled"), [scope, today]);
  const rows = data?.slice(0, LIMIT).map((b) => {
    const p = getPatientLabel(b.patientId, b.facilityId);
    const open = b.preOpChecklist.filter((i) => !i.done).length;
    return {
      id: b.id,
      primary: <span className="font-medium">{findProcedure(b.procedureId)?.name}</span>,
      secondary: `${p.name} · ${b.theatreName} · ${formatDateTime(b.scheduledStart)}`,
      aside: open > 0 ? <StatusBadge tone="warn">{open} pre-op checks open</StatusBadge> : <StatusBadge tone="ok">Ready</StatusBadge>,
    };
  });
  return <ListPanel title="Theatre list" description="Today and coming up" rows={rows} error={error} empty="No operations booked" />;
}
