/**
 * The demo "scribe": sorts a dictated consultation into SOAP parts.
 *
 * Each sentence goes to the part its words point to ("complains of" →
 * subjective, "on examination" → objective, "impression" → assessment,
 * "start", "review" → plan). A sentence with no clue stays with the part
 * before it, the way people talk. A real product would use a clinical
 * language model here; the shape of the result would stay the same.
 */
import type { SoapNote } from "@/lib/types";
import { isRichText, richTextToPlain, toEditorHtml } from "@/lib/utils/rich-text";

type Part = keyof SoapNote;

const CLUES: [Part, RegExp][] = [
  ["plan", /\b(plan|start (him|her|them|on)|commence\w*|prescrib\w*|give (him|her|them)|order(ed)?|request(ed)?|send for|refer\w*|admit\w*|review in|follow[- ]up|advis\w*|counsel\w*|continue (the|his|her)|increase (the|his|her)|reduce (the|his|her)|stop (the|his|her))\b/i],
  ["assessment", /\b(impression|assessment|diagnos\w*|likely|probabl\w*|suspect\w*|in keeping with|differential\w*|consistent with)\b/i],
  ["objective", /\b(on examination|examination|exam|o\/e|blood pressure|bp|pulse|temperature|temp|respiratory rate|spo2|oxygen|weight|chest (is )?clear|abdomen|tender\w*|pallor|jaundice|oedema|auscultation|heart sounds|crepitations|wheez\w*)\b/i],
  ["subjective", /\b(complain\w*|presents?|presented|history|since|for the past|days? ago|weeks? ago|reports?|says|feels?|denies|no history|has been|started having|patient (is|has))\b/i],
];

function sentences(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    .split(/(?<=[.?!])\s+|\s*\bfull stop\b\s*|\s*\bnew line\b\s*/i)
    .map((s) => s.trim())
    .filter(Boolean);
}

function capitalise(s: string): string {
  const t = s.charAt(0).toUpperCase() + s.slice(1);
  return /[.?!]$/.test(t) ? t : `${t}.`;
}

/** Sort a transcript into SOAP parts. Parts with nothing stay empty. */
export function draftSoapFromTranscript(transcript: string): SoapNote {
  const out: Record<Part, string[]> = { subjective: [], objective: [], assessment: [], plan: [] };
  let current: Part = "subjective";
  // The transcript box is a rich text editor: sort the words, not the formatting tags
  for (const sentence of sentences(richTextToPlain(transcript))) {
    const match = CLUES.find(([, re]) => re.test(sentence));
    if (match) current = match[0];
    out[current].push(capitalise(sentence));
  }
  return { subjective: out.subjective.join(" "), objective: out.objective.join(" "), assessment: out.assessment.join(" "), plan: out.plan.join(" ") };
}

/** Add the scribe's draft under what the doctor has already typed. */
export function mergeSoap(current: SoapNote, draft: SoapNote): SoapNote {
  const join = (a: string, b: string) => {
    if (!a.trim() || !b.trim()) return a.trim() || b.trim();
    // A part with bold, lists etc. is HTML, so the draft goes in as a new paragraph
    return isRichText(a) ? `${a.trim()}${toEditorHtml(b.trim())}` : `${a.trim()}\n${b.trim()}`;
  };
  return { subjective: join(current.subjective, draft.subjective), objective: join(current.objective, draft.objective), assessment: join(current.assessment, draft.assessment), plan: join(current.plan, draft.plan) };
}

/** A sample dictation, for browsers without speech recognition or a quiet demo room. */
export const SAMPLE_DICTATION =
  "Patient complains of fever and headache for three days. Paracetamol taken at home gave little relief. No vomiting. On examination temperature is 38.6 degrees, pulse 104, mild pallor, chest is clear, abdomen soft and not tender. Impression is uncomplicated falciparum malaria. Plan: malaria parasite test and full blood count, start them on artemether lumefantrine for three days, paracetamol for fever, plenty of fluids, review in three days, or earlier if vomiting or drowsy.";
