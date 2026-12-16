"use client";

import { PERMANENT_NOTE, SummaryList, useConfirm } from "@/components/molecules/confirm-provider";
import { useState, type FormEvent } from "react";
import { authoriseResult, imagingReportSchema, recordImagingReport, type ImagingWorkItem } from "@/lib/data";
import { FormField } from "@/components/molecules/form-field";
import { InfoList } from "@/components/molecules/info-list";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RichText } from "@/components/ui/rich-text";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import { isRichText, toEditorHtml } from "@/lib/utils/rich-text";

/**
 * One report text from the two boxes. Plain text keeps the old "Findings: …" and
 * "Impression: …" lines; if either box has bold, lists etc., both are joined as HTML.
 */
function joinReport(findings: string, impression: string): string {
  if (!isRichText(findings) && !isRichText(impression)) return `Findings: ${findings}\nImpression: ${impression}`;
  return `<p><strong>Findings</strong></p>${toEditorHtml(findings)}<p><strong>Impression</strong></p>${toEditorHtml(impression)}`;
}

/** Write the report for a study that has been scanned. It goes to "To sign off". */
export function ReportDialog({ item, onClose }: { item: ImagingWorkItem | null; onClose: () => void }) {
  return (
    <Dialog open={!!item} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl sm:max-w-lg">{item && <ReportForm item={item} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function ReportForm({ item, onClose }: { item: ImagingWorkItem; onClose: () => void }) {
  const [findings, setFindings] = useState("");
  const [impression, setImpression] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const confirm = useConfirm();

  async function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = imagingReportSchema.safeParse({ findings, impression });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      return setErrors(next);
    }
    const ok = await confirm({
        title: "Save this report?",
        description: "The report goes to the radiologist to sign off. Check the findings before saving.",
        confirmLabel: "Save report",
        kind: "permanent",
        details: <SummaryList rows={[["Study", item.test.name], ["Patient", item.patient.name], ["Impression", <RichText key="impression" value={parsed.data.impression} />]]} />,
      });
    if (!ok) return;
    try {
      recordImagingReport(item.request.id, joinReport(parsed.data.findings, parsed.data.impression));
      onClose();
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>Report: {item.test.name}</DialogTitle>
        <DialogDescription>
          {item.patient.name}, {item.patient.age} y. Ordered by {item.orderedBy}
          {item.request.clinicalNote ? ` for: ${item.request.clinicalNote}` : "."}
        </DialogDescription>
      </DialogHeader>
      <FormField id="ir-findings" label="Findings" error={errors.findings}>
        <RichTextEditor id="ir-findings" rows={5} value={findings} onValueChange={(v) => setFindings(v)} placeholder="For example: Lungs clear. Heart size normal. No pleural effusion." aria-invalid={!!errors.findings || undefined} />
      </FormField>
      <FormField id="ir-impression" label="Impression" hint="The answer for the doctor, in one line" error={errors.impression}>
        <RichTextEditor id="ir-impression" rows={2} value={impression} onValueChange={(v) => setImpression(v)} placeholder="For example: Normal chest X-ray." aria-invalid={!!errors.impression || undefined} />
      </FormField>
      {errors.form && (
        <p role="alert" className="text-sm font-medium text-destructive-foreground">
          {errors.form}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Save report</Button>
      </DialogFooter>
    </form>
  );
}

/** Read the report and sign it off. Needs a current RRBN or MDCN licence (checked in the data layer). */
export function ImagingSignOffDialog({ item, onClose }: { item: ImagingWorkItem | null; onClose: () => void }) {
  const [error, setError] = useState("");
  const confirm = useConfirm();
  const close = () => {
    setError("");
    onClose();
  };
  async function sign() {
    if (!item) return;
    const ok = await confirm({
      title: "Sign off this report?",
      description: `${PERMANENT_NOTE} The doctor sees it straight away.`,
      confirmLabel: "Sign off",
      kind: "permanent",
      details: <SummaryList rows={[["Study", item.test.name], ["Patient", item.patient.name]]} />,
    });
    if (!ok) return;
    try {
      authoriseResult(item.request.id);
      close();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <Dialog open={!!item} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Sign off: {item?.test.name}</DialogTitle>
          <DialogDescription>Once signed off, the report is final and shows on the patient&apos;s chart.</DialogDescription>
        </DialogHeader>
        {item && (
          <div className="space-y-3 rounded-xl border p-4">
            <InfoList
              items={[
                { label: "Patient", value: `${item.patient.name}, ${item.patient.age} y` },
                { label: "Accession", value: item.request.imaging?.accessionNumber ?? "" },
                { label: "Reported by", value: item.reportedBy ?? "" },
              ]}
            />
            <RichText value={item.report?.conclusion} className="text-sm" />
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm font-medium text-destructive-foreground">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={close}>
            Not yet
          </Button>
          <Button onClick={sign}>Sign off report</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
