"use client";

import { SummaryList, useConfirm } from "@/components/molecules/confirm-provider";
import { useState, type FormEvent } from "react";
import { getReferralTargets, referPatient, staffName } from "@/lib/data";
import { useData, useSession } from "@/lib/hooks/use-data";
import type { RequestPriority } from "@/lib/types";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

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

/**
 * Refer the patient to another facility in the group. The receiving
 * facility sees it in its referral inbox, the patient gets an MRN there
 * (same MPI id), and a referral letter is saved to their documents.
 */
export function ReferralDialog({ subject, onClose }: { subject: ReferralSubject | null; onClose: () => void }) {
  const { user } = useSession();
  const fromFacility = subject?.facilityId ?? "";
  const { data: targets = [] } = useData(() => (fromFacility ? getReferralTargets(fromFacility) : []), [fromFacility]);
  const [target, setTarget] = useState("");
  const [priority, setPriority] = useState<RequestPriority>("routine");
  const [reason, setReason] = useState("");
  const [letter, setLetter] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const confirm = useConfirm();
  const [sent, setSent] = useState<string>();

  function close() {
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
    if (reason.trim().length < 5) next.reason = "Give the reason for referral";
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    // A short letter is written for the doctor if they leave it blank
    const body =
      letter.trim() ||
      `Dear colleague, please see ${subject.patientName} (${subject.patientAge} years). Reason: ${reason.trim()}. Presenting complaint: ${subject.complaint}. Thank you. ${staffName(user)}.`;
    const ok = await confirm({
      title: "Send this referral?",
      description: "The receiving facility sees it straight away, with the letter. It becomes part of the record.",
      confirmLabel: "Send referral",
      kind: "permanent",
      details: <SummaryList rows={[["Patient", subject.patientName], ["Priority", priority], ["Reason", reason.trim()]]} />,
    });
    if (!ok) return;
    try {
      referPatient(subject.encounterId, target, reason.trim(), body, priority);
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
                {subject?.patientName} now appears in the referral inbox at {sent}. The letter is saved in their documents.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button onClick={close}>Done</Button>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={submit} noValidate className="space-y-4">
            <DialogHeader>
              <DialogTitle>Refer to another facility</DialogTitle>
              <DialogDescription>{subject?.patientName} keeps one MPI id; the receiving facility gives them a record number.</DialogDescription>
            </DialogHeader>
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField id="refer-target" label="Refer to" error={errors.target}>
                <ChoiceSelect id="refer-target" value={target} onChange={setTarget} invalid={!!errors.target} options={targets.map((t) => ({ value: t.id, label: t.name }))} />
              </FormField>
              <FormField id="refer-priority" label="How soon">
                <ChoiceSelect id="refer-priority" value={priority} onChange={(v) => setPriority(v as RequestPriority)} options={PRIORITIES} />
              </FormField>
            </div>
            <FormField id="refer-reason" label="Reason" error={errors.reason}>
              <Textarea id="refer-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="For example: needs specialist obstetric review" aria-invalid={!!errors.reason || undefined} />
            </FormField>
            <FormField id="refer-letter" label="Referral letter" optional hint="Leave blank and a short letter is written from the details above.">
              <Textarea id="refer-letter" rows={4} value={letter} onChange={(e) => setLetter(e.target.value)} />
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
