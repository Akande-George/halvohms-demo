"use client";

import { useMemo, useState, type FormEvent } from "react";
import { TriangleAlert } from "lucide-react";
import { bookTheatre, findTheatreClashes, getTheatreTeamOptions, theatreBookingSchema, type TheatreDesk } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import type { TheatreTeamRole } from "@/lib/types";
import { lagosToIso } from "@/lib/utils/time";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { FormSection } from "@/components/molecules/form-section";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { PatientPicker, type PickedPatient } from "../patients/patient-picker";

const NONE = "none";

/** Book an operation at the facility chosen in the switcher. */
export function BookTheatreDialog({ open, facilityId, date, desk, onClose, onBooked }: { open: boolean; facilityId: string; date: string; desk: TheatreDesk; onClose: () => void; onBooked: (date: string) => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl sm:max-w-xl">{open && <BookForm facilityId={facilityId} date={date} desk={desk} onClose={onClose} onBooked={onBooked} />}</DialogContent>
    </Dialog>
  );
}

function BookForm({ facilityId, date: startDate, desk, onClose, onBooked }: { facilityId: string; date: string; desk: TheatreDesk; onClose: () => void; onBooked: (date: string) => void }) {
  const { data: staff = [] } = useData(() => getTheatreTeamOptions(facilityId), [facilityId]);
  const [patient, setPatient] = useState<PickedPatient | null>(null);
  const [procedureId, setProcedure] = useState("");
  const [theatreName, setTheatre] = useState(desk.theatres[0]);
  const [date, setDate] = useState(startDate);
  const [time, setTime] = useState("09:00");
  const [team, setTeam] = useState<Record<string, string>>({ surgeonId: "", assistantId: NONE, anaesthetistId: NONE, scrubNurseId: "", circulatingNurseId: NONE });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const procedure = desk.procedures.find((p) => p.id === procedureId);

  const pick = (key: string) => (value: string) => setTeam((t) => ({ ...t, [key]: value }));
  const optionsFor = (role: TheatreTeamRole, optional = false) => [
    ...(optional ? [{ value: NONE, label: "Nobody" }] : []),
    ...staff.filter((s) => s.roles.includes(role)).map((s) => ({ value: s.id, label: `${s.name} · ${s.detail}` })),
  ];
  const chosen = (key: string) => (team[key] && team[key] !== NONE ? team[key] : undefined);
  const teamList = (): { practitionerId: string; role: TheatreTeamRole }[] =>
    (
      [
        ["surgeonId", "surgeon"],
        ["assistantId", "assistant"],
        ["anaesthetistId", "anaesthetist"],
        ["scrubNurseId", "scrub-nurse"],
        ["circulatingNurseId", "circulating-nurse"],
      ] as const
    ).flatMap(([key, role]) => (chosen(key) ? [{ practitionerId: chosen(key)!, role }] : []));

  // Warn early about a busy theatre or a team member already in another operation
  const clashes = useMemo(
    () => (procedure && /^\d{4}-\d{2}-\d{2}$/.test(date) && /^\d{2}:\d{2}$/.test(time) ? findTheatreClashes({ facilityId, theatreName, scheduledStart: lagosToIso(date, time), durationMinutes: procedure.durationMinutes, team: teamList() }) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [procedure, date, time, theatreName, team, facilityId],
  );

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = theatreBookingSchema.safeParse({
      patientId: patient?.id ?? "",
      procedureId,
      theatreName,
      date,
      time,
      surgeonId: team.surgeonId,
      assistantId: chosen("assistantId"),
      anaesthetistId: chosen("anaesthetistId"),
      scrubNurseId: team.scrubNurseId,
      circulatingNurseId: chosen("circulatingNurseId"),
    });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      return setErrors(next);
    }
    try {
      bookTheatre({ patientId: parsed.data.patientId, procedureId, theatreName, scheduledStart: lagosToIso(date, time), team: teamList() }, facilityId);
      onBooked(date);
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <DialogHeader>
        <DialogTitle>Book an operation</DialogTitle>
        <DialogDescription>The pre-op and post-op checklists are added for you. The fee goes on the bill when the operation is completed.</DialogDescription>
      </DialogHeader>
      <FormSection title="Patient and procedure">
        <FormField id="tb-patient" label="Patient" error={errors.patientId}>
          <PatientPicker value={patient} onChange={setPatient} invalid={!!errors.patientId} />
        </FormField>
        <FormField id="tb-proc" label="Procedure" error={errors.procedureId} hint={procedure ? `${procedure.system} ${procedure.code} · about ${procedure.durationMinutes} minutes` : undefined}>
          <ChoiceSelect id="tb-proc" value={procedureId} onChange={setProcedure} placeholder="Choose a procedure" invalid={!!errors.procedureId} options={desk.procedures.map((p) => ({ value: p.id, label: p.name }))} />
        </FormField>
      </FormSection>
      <FormSection title="Where and when">
        <FormField id="tb-theatre" label="Theatre">
          <ChoiceSelect id="tb-theatre" value={theatreName} onChange={setTheatre} options={desk.theatres.map((t) => ({ value: t, label: t }))} />
        </FormField>
        <div className="grid grid-cols-2 gap-3">
          <FormField id="tb-date" label="Date" error={errors.date}>
            <Input id="tb-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-invalid={!!errors.date || undefined} />
          </FormField>
          <FormField id="tb-time" label="Start time" error={errors.time}>
            <Input id="tb-time" type="time" step={900} value={time} onChange={(e) => setTime(e.target.value)} aria-invalid={!!errors.time || undefined} />
          </FormField>
        </div>
      </FormSection>
      <FormSection title="Surgical team" description={procedure?.category === "minor" ? "A minor procedure can go ahead without an anaesthetist." : "Major and obstetric procedures need an anaesthetist."}>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField id="tb-surgeon" label="Surgeon" error={errors.surgeonId}>
            <ChoiceSelect id="tb-surgeon" value={team.surgeonId} onChange={pick("surgeonId")} placeholder="Choose" invalid={!!errors.surgeonId} options={optionsFor("surgeon")} />
          </FormField>
          <FormField id="tb-assistant" label="Assistant" optional error={errors.assistantId}>
            <ChoiceSelect id="tb-assistant" value={team.assistantId} onChange={pick("assistantId")} options={optionsFor("assistant", true)} />
          </FormField>
          <FormField id="tb-anaes" label="Anaesthetist" optional={procedure?.category === "minor"}>
            <ChoiceSelect id="tb-anaes" value={team.anaesthetistId} onChange={pick("anaesthetistId")} options={optionsFor("anaesthetist", true)} />
          </FormField>
          <FormField id="tb-scrub" label="Scrub nurse" error={errors.scrubNurseId}>
            <ChoiceSelect id="tb-scrub" value={team.scrubNurseId} onChange={pick("scrubNurseId")} placeholder="Choose" invalid={!!errors.scrubNurseId} options={optionsFor("scrub-nurse")} />
          </FormField>
          <FormField id="tb-circ" label="Circulating nurse" optional>
            <ChoiceSelect id="tb-circ" value={team.circulatingNurseId} onChange={pick("circulatingNurseId")} options={optionsFor("circulating-nurse", true)} />
          </FormField>
        </div>
      </FormSection>
      {clashes.length > 0 && (
        <ul className="space-y-1 rounded-lg bg-warning-tint px-3 py-2 text-sm text-warning-foreground" aria-live="polite">
          {clashes.map((c) => (
            <li key={c} className="flex items-start gap-2">
              <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" /> {c}
            </li>
          ))}
        </ul>
      )}
      {errors.form && (
        <p role="alert" className="rounded-lg bg-destructive-tint px-3 py-2 text-sm text-destructive-foreground">
          {errors.form}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Book operation</Button>
      </DialogFooter>
    </form>
  );
}
