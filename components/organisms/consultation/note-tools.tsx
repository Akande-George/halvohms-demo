"use client";

import { useState } from "react";
import { PERMANENT_NOTE, SummaryList, useConfirm } from "@/components/molecules/confirm-provider";
import { Check, Mic, Plus, Sparkles, Square } from "lucide-react";
import { addDiagnosis, orderLabTest, type Consultation } from "@/lib/data";
import { ENCOUNTER_FORMS, type EncounterForm } from "@/lib/codes/encounter-forms";
import { ICD10_CODES } from "@/lib/codes/icd10";
import { findLabTest } from "@/lib/codes/loinc";
import { useDictation } from "@/lib/hooks/use-dictation";
import type { SoapNote } from "@/lib/types";
import { draftSoapFromTranscript, SAMPLE_DICTATION } from "@/lib/utils/scribe";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RichTextEditor } from "@/components/ui/rich-text-editor";

/** "Use a form": pick a specialty structure for the note. */
export function FormPicker({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  return (
    <div className="min-w-56 flex-1 sm:max-w-xs">
      <Label htmlFor="encounter-form" className="mb-1.5 block text-xs text-muted-foreground">
        Encounter form
      </Label>
      <ChoiceSelect id="encounter-form" value={value} onChange={onChange} placeholder="Choose a specialty form" options={ENCOUNTER_FORMS.map((f) => ({ value: f.id, label: `${f.name} · ${f.use}` }))} />
    </div>
  );
}

/** One-click diagnoses and tests that usually go with the chosen form. */
export function FormSuggestions({ consultation, form }: { consultation: Consultation; form: EncounterForm }) {
  const [error, setError] = useState<string>();
  // Diagnoses from this visit and still-active ones from earlier visits count as already coded
  const coded = new Set([...consultation.diagnoses, ...consultation.history].map((d) => d.code.code));
  const ordered = new Set(consultation.orders.filter((o) => o.category === "laboratory").map((o) => o.code.code));
  const run = (action: () => void) => {
    try {
      action();
      setError(undefined);
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const chip = "h-8 rounded-full px-3 text-xs";
  const confirm = useConfirm();
  async function addCoded(code: string, display?: string) {
    const ok = await confirm({
      title: "Add this diagnosis?",
      description: PERMANENT_NOTE,
      confirmLabel: "Add diagnosis",
      kind: "permanent",
      details: <SummaryList rows={[["ICD-10", `${code} ${display ?? ""}`], ["Certainty", "Provisional"]]} />,
    });
    if (ok) run(() => addDiagnosis(consultation.encounter.id, code, { verification: "provisional" }));
  }
  return (
    <div className="space-y-2 rounded-xl bg-muted/50 p-3">
      <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Sparkles aria-hidden className="size-3.5" /> Often needed with the {form.name.toLowerCase()} form
      </p>
      <div className="flex flex-wrap gap-1.5">
        {form.diagnoses.map((code) => {
          const icd = ICD10_CODES.find((c) => c.code === code);
          const done = coded.has(code);
          return (
            <Button key={code} type="button" variant="outline" className={chip} disabled={done} onClick={() => void addCoded(code, icd?.display)}>
              {done ? <Check aria-hidden /> : <Plus aria-hidden />} {code} {icd?.display}
            </Button>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {form.tests.map((loinc) => {
          const test = findLabTest(loinc);
          const done = ordered.has(loinc);
          return (
            <Button key={loinc} type="button" variant="outline" className={chip} disabled={done || !test} onClick={() => run(() => orderLabTest(consultation.encounter.id, loinc))}>
              {done ? <Check aria-hidden /> : <Plus aria-hidden />} Order {test?.shortName ?? loinc}
            </Button>
          );
        })}
      </div>
      {error && (
        <p role="alert" className="text-xs text-destructive-foreground">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * The scribe: dictate the consultation, then sort it into the SOAP note.
 * Speech is turned into text by the browser's own speech service.
 */
export function ScribePanel({ onDraft }: { onDraft: (draft: SoapNote) => void }) {
  const d = useDictation();
  const transcript = d.text;
  return (
    <div className="space-y-2 rounded-xl border border-dashed p-3">
      <div className="flex flex-wrap items-center gap-2">
        {d.supported &&
          (d.listening ? (
            <Button type="button" size="sm" variant="destructive" onClick={d.stop}>
              <Square aria-hidden /> Stop dictating
            </Button>
          ) : (
            <Button type="button" size="sm" variant="outline" onClick={d.start}>
              <Mic aria-hidden /> Dictate
            </Button>
          ))}
        <Button type="button" size="sm" variant="ghost" onClick={() => d.setText(SAMPLE_DICTATION)}>
          Use a sample dictation
        </Button>
        {d.listening && (
          <span className="flex items-center gap-1.5 text-xs text-destructive-foreground" role="status">
            <span aria-hidden className="size-2 animate-pulse rounded-full bg-destructive" /> Listening
          </span>
        )}
      </div>
      <Label htmlFor="scribe-transcript" className="sr-only">
        Dictation
      </Label>
      <RichTextEditor id="scribe-transcript" rows={3} value={d.interim ? `${transcript} ${d.interim}` : transcript} onValueChange={(v) => d.setText(v)} placeholder={d.supported ? "Press Dictate and speak, or type here." : "This browser cannot take dictation. Type or paste what was said, or use the sample."} />
      {d.error && (
        <p role="alert" className="text-xs text-destructive-foreground">
          {d.error}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">Chrome sends audio to Google&rsquo;s speech service. Use only demo patients.</p>
        <Button
          type="button"
          size="sm"
          disabled={!transcript.trim() || d.listening}
          onClick={() => {
            onDraft(draftSoapFromTranscript(transcript));
            d.setText("");
          }}
        >
          <Sparkles aria-hidden /> Sort into the note
        </Button>
      </div>
    </div>
  );
}
