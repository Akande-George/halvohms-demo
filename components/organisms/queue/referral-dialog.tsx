"use client";

import { SummaryList, useConfirm } from "@/components/molecules/confirm-provider";
import { useState, type FormEvent } from "react";
import { getDepartmentReferralTargets, getReferralTargets, referPatient, referToDepartment, staffName } from "@/lib/data";
import { useData, useSession } from "@/lib/hooks/use-data";
import type { RequestPriority } from "@/lib/types";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RichText } from "@/components/ui/rich-text";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import { richTextLength, richTextToPlain } from "@/lib/utils/rich-text";

/** The visit being referred. */
export interface ReferralSubject {
  encounterId: string;
  facilityId: string;
  patientName: string;
  patientAge: number;
  complaint: string;
}

const PRIORITIES = [
  { value: "routine", label: "Routine" },
  { value: "urgent", label: "Urgent" },
  { value: "stat", label: "Immediately (stat)" },
];

const KINDS = [
  { value: "department", label: "Another department here" },
  { value: "facility", label: "Another facility in the group" },
];

/**
 * Refer the patient to another department in this facility, or to another
 * facility in the group.
 * - Department: the patient joins that department's queue now, for its nurses.
 * - Facility: the receiving facility sees it in its referral inbox and the
 *   patient gets an MRN there (same MPI id).
 * Either way a referral letter is saved to their documents.
 */
export function ReferralDialog({ subject, onClose }: { subject: ReferralSubject | null; onClose: () => void }) {
  const { user } = useSession();
  const fromFacility = subject?.facilityId ?? "";
  const [kind, setKind] = useState<"department" | "facility">("department");
  const { data: facilities = [] } = useData(() => (fromFacility ? getReferralTargets(fromFacility) : []), [fromFacility]);
  const { data: departments = [] } = useData(() => (subject ? getDepartmentReferralTargets(subject.encounterId) : []), [subject?.encounterId]);
  const targets = kind === "department" ? departments : facilities;
  const [target, setTarget] = useState("");
  const [priority, setPriority] = useState<RequestPriority>("routine");
  const [reason, setReason] = useState("");
  const [letter, setLetter] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const confirm = useConfirm();
  const [sent, setSent] = useState<string>();

  function close() {
    setKind("department");
    setTarget("");
    setPriority("routine");
    setReason("");
    setLetter("");
    setErrors({});
    setSent(undefined);
    onClose();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!subject || !user) return;
    const next: Record<string, string> = {};
    if (!target) next.target = "Choose where to refer them";
    // Reason and letter may be rich text: count only the words people can see
    if (richTextLength(reason) < 5) next.reason = "Give the reason for referral";
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    // A short letter is written for the doctor if they leave it blank (the reason goes in as plain words)
    const body =
      (richTextLength(letter) > 0 ? letter.trim() : "") ||
      `Dear colleague, please see ${subject.patientName} (${subject.patientAge} years). Reason: ${richTextToPlain(reason).replace(/\s+/g, " ")}. Presenting complaint: ${subject.complaint}. Thank you. ${staffName(user)}.`;
    const ok = await confirm({
      title: "Send this referral?",
      description:
        kind === "department"
          ? "The patient joins that department's queue now, waiting for its nurses. The letter becomes part of the record."
          : "The receiving facility sees it straight away, with the letter. It becomes part of the record.",
      confirmLabel: "Send referral",
      kind: "permanent",
      details: <SummaryList rows={[["Patient", subject.patientName], ["To", targets.find((t) => t.id === target)?.name ?? ""], ["Priority", priority], ["Reason", <RichText key="reason" value={reason.trim()} />]]} />,
    });
    if (!ok) return;
    try {
      if (kind === "department") referToDepartment(subject.encounterId, target, reason.trim(), body, priority);
      else referPatient(subject.encounterId, target, reason.trim(), body, priority);
      setSent(targets.find((t) => t.id === target)?.name);
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  return (
    <Dialog open={subject !== null} onOpenChange={(o) => !o && close()}>
      <DialogContent className="rounded-2xl sm:max-w-lg">
        {sent ? (
          <div className="space-y-4">
            <DialogHeader>
              <DialogTitle>Referral sent</DialogTitle>
              <DialogDescription>
                {kind === "department" ? `${subject?.patientName} is now in the ${sent} queue, waiting for the nurses.` : `${subject?.patientName} now appears in the referral inbox at ${sent}.`} The letter is saved in their documents.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button onClick={close}>Done</Button>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={submit} noValidate className="space-y-4">
            <DialogHeader>
              <DialogTitle>Refer the patient</DialogTitle>
              <DialogDescription>
                {kind === "department"
                  ? `${subject?.patientName} joins the other department's queue today; its nurses and doctors take over from there.`
                  : `${subject?.patientName} keeps one MPI id; the receiving facility gives them a record number.`}
              </DialogDescription>
            </DialogHeader>
            <FormField id="refer-kind" label="Send to">
              <ChoiceSelect
                id="refer-kind"
                value={kind}
                onChange={(v) => {
                  setKind(v as "department" | "facility");
                  setTarget("");
                }}
                options={KINDS}
              />
            </FormField>
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField id="refer-target" label={kind === "department" ? "Department" : "Facility"} error={errors.target}>
                <ChoiceSelect id="refer-target" value={target} onChange={setTarget} invalid={!!errors.target} options={targets.map((t) => ({ value: t.id, label: t.name }))} />
              </FormField>
              <FormField id="refer-priority" label="How soon">
                <ChoiceSelect id="refer-priority" value={priority} onChange={(v) => setPriority(v as RequestPriority)} options={PRIORITIES} />
              </FormField>
            </div>
            <FormField id="refer-reason" label="Reason" error={errors.reason}>
              <RichTextEditor id="refer-reason" rows={2} value={reason} onValueChange={(v) => setReason(v)} placeholder="For example: needs specialist obstetric review" aria-invalid={!!errors.reason || undefined} />
            </FormField>
            <FormField id="refer-letter" label="Referral letter" optional hint="Leave blank and a short letter is written from the details above.">
              <RichTextEditor id="refer-letter" rows={4} value={letter} onValueChange={(v) => setLetter(v)} />
            </FormField>
            {errors.form && (
              <Alert variant="destructive">
                <AlertDescription>{errors.form}</AlertDescription>
              </Alert>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={close}>
                Cancel
              </Button>
              <Button type="submit">Send referral</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
