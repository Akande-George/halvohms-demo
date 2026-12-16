"use client";

import { useState, type FormEvent } from "react";
import { saveSoapNote, type Consultation } from "@/lib/data";
import type { SoapNote } from "@/lib/types";
import { formatTime } from "@/lib/utils/time";
import { findEncounterForm } from "@/lib/codes/encounter-forms";
import { mergeSoap } from "@/lib/utils/scribe";
import { FormField } from "@/components/molecules/form-field";
import { PanelCard } from "@/components/molecules/panel-card";
import { Button } from "@/components/ui/button";
import { RichText } from "@/components/ui/rich-text";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import { FormPicker, FormSuggestions, ScribePanel } from "./note-tools";

const PARTS: { key: keyof SoapNote; label: string; hint: string }[] = [
  { key: "subjective", label: "Subjective: what the patient says", hint: "Complaint, history, how long, what they have taken" },
  { key: "objective", label: "Objective: what you found", hint: "Examination findings (vital signs are already saved)" },
  { key: "assessment", label: "Assessment", hint: "Your impression; code the diagnosis below" },
  { key: "plan", label: "Plan", hint: "Tests, treatment, advice and follow-up" },
];

const EMPTY: SoapNote = { subjective: "", objective: "", assessment: "", plan: "" };

/** The consultation note in SOAP format. Saved on the encounter (and audited). */
export function SoapCard({ consultation }: { consultation: Consultation }) {
  const { encounter, canWrite } = consultation;
  const [note, setNote] = useState<SoapNote>(encounter.soap ?? EMPTY);
  const [savedAt, setSavedAt] = useState<string>();
  const [error, setError] = useState<string>();
  const [formId, setFormId] = useState("");
  const form = findEncounterForm(formId);
  const changed = JSON.stringify(note) !== JSON.stringify(encounter.soap ?? EMPTY);

  // A form fills only the parts still empty, so nothing already typed is lost
  function applyForm(id: string) {
    setFormId(id);
    const chosen = findEncounterForm(id);
    if (chosen) setNote((n) => ({ subjective: n.subjective || chosen.soap.subjective, objective: n.objective || chosen.soap.objective, assessment: n.assessment || chosen.soap.assessment, plan: n.plan || chosen.soap.plan }));
  }

  function save(event: FormEvent) {
    event.preventDefault();
    try {
      saveSoapNote(encounter.id, note);
      setSavedAt(new Date().toISOString());
      setError(undefined);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (!canWrite) {
    return (
      <PanelCard title="Consultation note">
        <dl className="grid gap-4 px-5 pb-5 sm:grid-cols-2">
          {PARTS.map((p) => (
            <div key={p.key}>
              <dt className="text-xs font-medium text-muted-foreground">{p.label}</dt>
              <dd className="mt-1 text-sm">{encounter.soap?.[p.key] ? <RichText value={encounter.soap[p.key]} /> : "Not recorded"}</dd>
            </div>
          ))}
        </dl>
      </PanelCard>
    );
  }

  return (
    <PanelCard title="Consultation note" description="SOAP format">
      <form onSubmit={save} className="space-y-4 px-5 pb-5">
        <div className="flex flex-wrap items-end gap-3">
          <FormPicker value={formId} onChange={applyForm} />
        </div>
        {form && <FormSuggestions consultation={consultation} form={form} />}
        <ScribePanel onDraft={(draft) => setNote((n) => mergeSoap(n, draft))} />
        <div className="grid gap-4 md:grid-cols-2">
          {PARTS.map((p) => (
            <FormField key={p.key} id={`soap-${p.key}`} label={p.label} hint={p.hint}>
              <RichTextEditor id={`soap-${p.key}`} rows={4} value={note[p.key]} onValueChange={(v) => setNote((n) => ({ ...n, [p.key]: v }))} />
            </FormField>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-end gap-3">
          <span className="text-xs text-muted-foreground" role="status">
            {error ? <span className="text-destructive-foreground">{error}</span> : changed ? "Unsaved changes" : savedAt ? `Saved at ${formatTime(savedAt)}` : ""}
          </span>
          <Button type="submit" disabled={!changed}>
            Save note
          </Button>
        </div>
      </form>
    </PanelCard>
  );
}
