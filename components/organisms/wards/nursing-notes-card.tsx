"use client";

import { PERMANENT_NOTE, SummaryList, useConfirm } from "@/components/molecules/confirm-provider";
import { useState, type FormEvent } from "react";
import { NotebookPen } from "lucide-react";
import { addNursingNote, nursingNoteSchema, type InpatientView } from "@/lib/data";
import { formatDateTime, shiftAt } from "@/lib/utils/time";
import { StatusBadge } from "@/components/atoms/status-badge";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { EmptyState } from "@/components/molecules/empty-state";
import { FormField } from "@/components/molecules/form-field";
import { PanelCard } from "@/components/molecules/panel-card";
import { Button } from "@/components/ui/button";
import { RichText } from "@/components/ui/rich-text";
import { RichTextEditor } from "@/components/ui/rich-text-editor";

const SHIFTS = [
  { value: "morning", label: "Morning (8 am – 2 pm)" },
  { value: "afternoon", label: "Afternoon (2 pm – 8 pm)" },
  { value: "night", label: "Night (8 pm – 8 am)" },
];

/** Nursing notes for this stay, newest first, with a form to add one. */
export function NursingNotesCard({ view }: { view: InpatientView }) {
  const [shift, setShift] = useState<string>(() => shiftAt());
  const [text, setText] = useState("");
  const [errors, setErrors] = useState<{ shift?: string; text?: string; form?: string }>({});
  const confirm = useConfirm();

  async function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = nursingNoteSchema.safeParse({ shift, text });
    if (!parsed.success) {
      const f = parsed.error.flatten().fieldErrors;
      setErrors({ shift: f.shift?.[0], text: f.text?.[0] });
      return;
    }
    const ok = await confirm({
      title: "Save this nursing note?",
      description: PERMANENT_NOTE,
      confirmLabel: "Save note",
      kind: "permanent",
      details: <SummaryList rows={[["Shift", SHIFTS.find((s) => s.value === parsed.data.shift)?.label ?? parsed.data.shift], ["Note", <RichText key="note" value={parsed.data.text} />]]} />,
    });
    if (!ok) return;
    try {
      addNursingNote(view.encounter.id, parsed.data.text, parsed.data.shift);
      setText("");
      setErrors({});
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  return (
    <PanelCard title="Nursing notes" description="Observations, care given and handover">
      {view.can.notes && (
        <form onSubmit={submit} noValidate className="space-y-3 border-t px-5 py-4">
          <div className="grid gap-3 sm:grid-cols-[14rem_1fr]">
            <FormField id="note-shift" label="Shift" error={errors.shift}>
              <ChoiceSelect id="note-shift" value={shift} onChange={setShift} options={SHIFTS} />
            </FormField>
            <FormField id="note-text" label="Note" error={errors.text ?? errors.form}>
              <RichTextEditor
                id="note-text"
                rows={3}
                value={text}
                onValueChange={(v) => setText(v)}
                placeholder="For example: slept well, afebrile, tolerating oral fluids, IV line patent"
                aria-invalid={!!errors.text || undefined}
              />
            </FormField>
          </div>
          <div className="flex justify-end">
            <Button type="submit" size="sm">
              Add note
            </Button>
          </div>
        </form>
      )}
      {view.notes.length === 0 ? (
        <EmptyState icon={NotebookPen} title="No nursing notes yet" />
      ) : (
        <ul className="divide-y border-t">
          {view.notes.map((n) => (
            <li key={n.id} className="space-y-1 px-5 py-3">
              <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <StatusBadge tone="neutral" dot={false}>
                  {n.shift[0].toUpperCase() + n.shift.slice(1)} shift
                </StatusBadge>
                {n.author} · {formatDateTime(n.writtenAt)}
              </p>
              <RichText value={n.text} className="text-sm" />
            </li>
          ))}
        </ul>
      )}
    </PanelCard>
  );
}
