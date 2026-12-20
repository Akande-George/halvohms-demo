"use client";

import { SummaryList, useConfirm } from "@/components/molecules/confirm-provider";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Printer } from "lucide-react";
import { externalReferralSchema, getDepartmentReferralTargets, getReferralLetterId, getReferralTargets, referExternally, referPatient, referToDepartment, staffName, type ExternalReferralInput } from "@/lib/data";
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
import { EMPTY_EXTERNAL, ExternalHospitalFields } from "./external-hospital-fields";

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

type Kind = "department" | "facility" | "external";

const KINDS = [
  { value: "department", label: "Another department here" },
  { value: "facility", label: "Another facility in the group" },
  { value: "external", label: "A hospital outside the group" },
];

/**
 * Refer the patient to another department in this facility, to another
 * facility in the group, or to a hospital outside the group.
 * - Department: the patient joins that department's queue now, for its nurses.
 * - Facility: the receiving facility sees it in its referral inbox and the
 *   patient gets an MRN there (same MPI id).
 * - Outside hospital: nothing arrives in any of our inboxes; the letter is
 *   printed for the patient to carry, or emailed to the hospital.
 * Every referral saves a letter to their documents, ready to print.
 */
export function ReferralDialog({ subject, onClose }: { subject: ReferralSubject | null; onClose: () => void }) {
  const { user } = useSession();
  const fromFacility = subject?.facilityId ?? "";
  const [kind, setKind] = useState<Kind>("department");
  const { data: facilities = [] } = useData(() => (fromFacility ? getReferralTargets(fromFacility) : []), [fromFacility]);
  const { data: departments = [] } = useData(() => (subject ? getDepartmentReferralTargets(subject.encounterId) : []), [subject?.encounterId]);
  const targets = kind === "department" ? departments : kind === "facility" ? facilities : [];
  const [target, setTarget] = useState("");
  const [priority, setPriority] = useState<RequestPriority>("routine");
  const [reason, setReason] = useState("");
  const [letter, setLetter] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const confirm = useConfirm();
  const [external, setExternal] = useState<ExternalReferralInput>(EMPTY_EXTERNAL);
  const [extErrors, setExtErrors] = useState<Partial<Record<keyof ExternalReferralInput, string>>>({});
  // After sending: where to, and the letter to print
  const [sent, setSent] = useState<{ to: string; letterId?: string }>();

  function close() {
    setKind("department");
    setTarget("");
    setPriority("routine");
    setReason("");
    setLetter("");
    setErrors({});
    setExternal(EMPTY_EXTERNAL);
    setExtErrors({});
    setSent(undefined);
    onClose();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!subject || !user) return;
    const next: Record<string, string> = {};
    if (kind !== "external" && !target) next.target = "Choose where to refer them";
    // Reason and letter may be rich text: count only the words people can see
    if (richTextLength(reason) < 5) next.reason = "Give the reason for referral";
    // An outside hospital is checked with its own form rules
    const ext = kind === "external" ? externalReferralSchema.safeParse(external) : null;
    const extFieldErrors = ext && !ext.success ? Object.fromEntries(Object.entries(ext.error.flatten().fieldErrors).map(([k, v]) => [k, v?.[0]])) : {};
    if (kind === "external" && !external.directoryId) extFieldErrors.name = "Choose the hospital, or Another hospital to type it in";
    setErrors(next);
    setExtErrors(extFieldErrors);
    if (Object.keys(next).length > 0 || Object.keys(extFieldErrors).length > 0) return;
    const toName = kind === "external" ? external.name.trim() : (targets.find((t) => t.id === target)?.name ?? "");
    // A short letter is written for the doctor if they leave it blank (the reason goes in as plain words)
    const body =
      (richTextLength(letter) > 0 ? letter.trim() : "") ||
      `Dear colleague, please see ${subject.patientName} (${subject.patientAge} years). Reason: ${richTextToPlain(reason).replace(/\s+/g, " ")}. Presenting complaint: ${subject.complaint}. Thank you. ${staffName(user)}.`;
    const ok = await confirm({
      title: "Send this referral?",
      description:
        kind === "department"
          ? "The patient joins that department's queue now, waiting for its nurses. The letter becomes part of the record."
          : kind === "facility"
            ? "The receiving facility sees it straight away, with the letter. It becomes part of the record."
            : external.method === "email"
              ? `The letter is recorded as emailed to ${external.email}. It becomes part of the record, and you can print a copy.`
              : "Next you can print the letter for the patient to take. It becomes part of the record.",
      confirmLabel: "Send referral",
      kind: "permanent",
      details: <SummaryList rows={[["Patient", subject.patientName], ["To", toName], ["Priority", priority], ["Reason", <RichText key="reason" value={reason.trim()} />]]} />,
    });
    if (!ok) return;
    try {
      if (kind === "external") {
        const { letterId } = referExternally(subject.encounterId, external, reason.trim(), body, priority);
        setSent({ to: toName, letterId });
      } else {
        const request = kind === "department" ? referToDepartment(subject.encounterId, target, reason.trim(), body, priority).request : referPatient(subject.encounterId, target, reason.trim(), body, priority);
        setSent({ to: toName, letterId: getReferralLetterId(request.id) });
      }
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  return (
    <Dialog open={subject !== null} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl sm:max-w-lg">
        {sent ? (
          <div className="space-y-4">
            <DialogHeader>
              <DialogTitle>Referral sent</DialogTitle>
              <DialogDescription>
                {kind === "department"
                  ? `${subject?.patientName} is now in the ${sent.to} queue, waiting for the nurses.`
                  : kind === "facility"
                    ? `${subject?.patientName} now appears in the referral inbox at ${sent.to}.`
                    : `${subject?.patientName} is referred to ${sent.to}${external.method === "email" ? `, and the letter is recorded as emailed to ${external.email}` : ". Print the letter for them to take along"}.`}{" "}
                The letter is saved in their documents.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              {sent.letterId && (
                <Button variant={kind === "external" && external.method === "print" ? "default" : "outline"} asChild>
                  <Link href={`/print/documents/${sent.letterId}`}>
                    <Printer aria-hidden /> Print referral letter
                  </Link>
                </Button>
              )}
              <Button variant={kind === "external" && external.method === "print" ? "outline" : "default"} onClick={close}>
                Done
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={submit} noValidate className="space-y-4">
            <DialogHeader>
              <DialogTitle>Refer the patient</DialogTitle>
              <DialogDescription>
                {kind === "department"
                  ? `${subject?.patientName} joins the other department's queue today; its nurses and doctors take over from there.`
                  : kind === "facility"
                    ? `${subject?.patientName} keeps one MPI id; the receiving facility gives them a record number.`
                    : `For a hospital that does not use Halvo HMS. The letter goes with the patient, printed, or by email.`}
              </DialogDescription>
            </DialogHeader>
            <FormField id="refer-kind" label="Send to">
              <ChoiceSelect
                id="refer-kind"
                value={kind}
                onChange={(v) => {
                  setKind(v as Kind);
                  setTarget("");
                }}
                options={KINDS}
              />
            </FormField>
            {kind === "external" && (
              <ExternalHospitalFields
                value={external}
                errors={extErrors}
                onChange={(v) => {
                  setExternal(v);
                  setExtErrors({});
                }}
              />
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              {kind !== "external" && (
                <FormField id="refer-target" label={kind === "department" ? "Department" : "Facility"} error={errors.target}>
                  <ChoiceSelect id="refer-target" value={target} onChange={setTarget} invalid={!!errors.target} options={targets.map((t) => ({ value: t.id, label: t.name }))} />
                </FormField>
              )}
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
