import Link from "next/link";
import { ClipboardList } from "lucide-react";
import type { MessageView } from "@/lib/data";
import { RichText } from "@/components/ui/rich-text";

const SECTIONS = [
  ["situation", "Situation"],
  ["background", "Background"],
  ["assessment", "Assessment"],
  ["recommendation", "What to do next"],
] as const;

/** A shift handover inside a bubble: the patient (if any), then the four headings. */
export function HandoverCard({ handover }: { handover: NonNullable<MessageView["handover"]> }) {
  // Readers who may not open this patient never see the note or the name
  if ("hidden" in handover) return <p className="italic">Handover about a patient you are not caring for</p>;
  const { note, patient } = handover;
  return (
    <div className="space-y-2">
      <p className="flex items-center gap-1.5 font-semibold">
        <ClipboardList aria-hidden className="size-4 shrink-0" /> Shift handover
      </p>
      {patient && (
        <p>
          <Link href={`/patients/${patient.id}`} className="font-medium underline underline-offset-2">
            {patient.name}
          </Link>{" "}
          <span className="opacity-90">({patient.mrn})</span>
        </p>
      )}
      {SECTIONS.map(([key, label]) => (
        <div key={key}>
          <p className="text-xs font-semibold tracking-wide uppercase opacity-90">{label}</p>
          {/* Each part may carry bold, italic or lists from the editor */}
          <RichText value={note[key]} />
        </div>
      ))}
    </div>
  );
}
