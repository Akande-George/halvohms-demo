"use client";

import { useState, type FormEvent } from "react";
import { Stethoscope } from "lucide-react";
import { appointMedicalDirector, getMedicalDirectors, type MedicalDirectorRow } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import type { FacilityScope } from "@/lib/types";
import { StatusBadge } from "@/components/atoms/status-badge";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { PanelCard } from "@/components/molecules/panel-card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RichTextEditor } from "@/components/ui/rich-text-editor";

/** Appoint a new Medical Director. The current one goes back to being a Medical Officer. */
function AppointForm({ row, onClose, onSaved }: { row: MedicalDirectorRow; onClose: () => void; onSaved: (message: string) => void }) {
  const [personId, setPerson] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!personId) return setError("Choose the doctor to appoint.");
    try {
      appointMedicalDirector(row.facilityId, personId, reason);
      onSaved(`${row.candidates.find((c) => c.id === personId)?.name} is now Medical Director of ${row.facilityName}.`);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>Medical Director of {row.facilityName}</DialogTitle>
        <DialogDescription>
          Each facility has one Medical Director. They approve the doctors&apos; leave and rota, see quality measures and countersign death certificates.
          {row.director && ` ${row.director.name} will go back to being a Medical Officer.`}
        </DialogDescription>
      </DialogHeader>
      <FormField id="md-person" label="Doctor">
        <ChoiceSelect id="md-person" value={personId} onChange={setPerson} placeholder="Choose a doctor" options={row.candidates.map((c) => ({ value: c.id, label: `${c.name} · ${c.title}` }))} />
      </FormField>
      <FormField id="md-reason" label="Reason">
        <RichTextEditor id="md-reason" rows={2} value={reason} onValueChange={(v) => setReason(v)} placeholder="For example: appointed by the board of trustees, December 2026" />
      </FormField>
      {error && (
        <p role="alert" className="rounded-lg bg-destructive-tint px-3 py-2 text-sm text-destructive-foreground">
          {error}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Appoint</Button>
      </DialogFooter>
    </form>
  );
}

/** Who is Medical Director at each facility in view, with a button to appoint a new one. */
export function MedicalDirectorPanel({ scope, onSaved }: { scope: FacilityScope; onSaved: (message: string) => void }) {
  const { data } = useData(() => getMedicalDirectors(scope), [scope]);
  const [editing, setEditing] = useState<MedicalDirectorRow | null>(null);
  if (!data || data.rows.length === 0) return null;
  return (
    <PanelCard title="Medical Directors" description="One per facility. Every other doctor is a Medical Officer.">
      <ul className="divide-y">
        {data.rows.map((row) => (
          <li key={row.facilityId} className="flex flex-wrap items-center gap-3 px-5 py-3">
            <Stethoscope aria-hidden className="size-4 text-muted-foreground" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{row.facilityName}</p>
              <p className="text-sm text-muted-foreground">{row.director ? `${row.director.name} · ${row.director.title}` : "No Medical Director yet"}</p>
            </div>
            {!row.director && <StatusBadge tone="warn">Vacant</StatusBadge>}
            {data.canAppoint && row.candidates.length > 0 && (
              <Button variant="outline" size="sm" onClick={() => setEditing(row)} aria-label={`Appoint Medical Director of ${row.facilityName}`}>
                Appoint
              </Button>
            )}
          </li>
        ))}
      </ul>
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="rounded-2xl sm:max-w-lg">
          {editing && (
            <AppointForm
              row={editing}
              onClose={() => setEditing(null)}
              onSaved={(message) => {
                setEditing(null);
                onSaved(message);
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </PanelCard>
  );
}
