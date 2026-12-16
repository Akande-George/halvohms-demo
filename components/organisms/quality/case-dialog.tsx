"use client";

import { useState } from "react";
import { addQualityCaseNote, assignQualityCase, closeQualityCase, getQualityAssignees, QUALITY_KIND_LABEL, QUALITY_STATUS_LABEL, type QualityCaseRow } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import { formatDateTime } from "@/lib/utils/time";
import { richTextLength } from "@/lib/utils/rich-text";
import { StatusBadge } from "@/components/atoms/status-badge";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { ReasonDialog } from "@/components/organisms/reason-dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import { RichText } from "@/components/ui/rich-text";
import { caseTone } from "./case-tone";

/**
 * One case: what happened, its history, and the follow-up actions:
 * assign it to someone, add a note, or close it with an outcome.
 */
export function CaseDialog({ row, canUpdate, onClose }: { row: QualityCaseRow | null; canUpdate: boolean; onClose: () => void }) {
  const c = row?.qualityCase;
  const live = !!c && c.caseStatus !== "closed" && canUpdate;
  const { data: staff = [] } = useData(() => (c && live ? getQualityAssignees(c.facilityId) : []), [c?.facilityId, live]);
  const [assignee, setAssignee] = useState("");
  const [note, setNote] = useState("");
  const [closing, setClosing] = useState(false);
  const [error, setError] = useState("");

  function run(action: () => unknown, after?: () => void) {
    try {
      setError("");
      action();
      after?.();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function close() {
    setAssignee("");
    setNote("");
    setError("");
    onClose();
  }

  return (
    <>
      <Dialog open={!!row && !closing} onOpenChange={(o) => !o && close()}>
        <DialogContent className="max-h-[92svh] overflow-y-auto rounded-2xl sm:max-w-xl">
          {row && c && (
            <div className="space-y-4">
              <DialogHeader>
                <DialogTitle>{c.title}</DialogTitle>
                <DialogDescription>
                  {c.reference} · {QUALITY_KIND_LABEL[c.kind]} · logged {formatDateTime(c.createdAt)} · {row.facilityName}
                </DialogDescription>
              </DialogHeader>
              <div className="flex flex-wrap gap-2">
                <StatusBadge tone={caseTone(c)}>{QUALITY_STATUS_LABEL[c.caseStatus]}</StatusBadge>
                {c.severity && <StatusBadge tone={c.severity === "severe" ? "danger" : c.severity === "moderate" ? "warn" : "neutral"}>{c.severity[0].toUpperCase() + c.severity.slice(1)}</StatusBadge>}
                {row.departmentName && <StatusBadge tone="neutral" dot={false}>{row.departmentName}</StatusBadge>}
                {row.patientName && <StatusBadge tone="info" dot={false}>Patient: {row.patientName}</StatusBadge>}
              </div>
              {/* Description, outcome and notes may carry bold, italic or lists from the editor */}
              <RichText value={c.description} className="text-sm leading-relaxed text-foreground" />
              {row.assigneeName && <p className="text-sm text-muted-foreground">Being looked into by {row.assigneeName}.</p>}
              {c.outcome && (
                <div className="rounded-lg bg-success-tint px-3 py-2 text-sm text-success-foreground">
                  <span className="font-medium">Outcome:</span> <RichText value={c.outcome} />
                </div>
              )}

              <section aria-labelledby="qc-history">
                <h3 id="qc-history" className="mb-2 text-sm font-semibold text-foreground">
                  History
                </h3>
                {row.updates.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No follow-up yet.</p>
                ) : (
                  <ol className="space-y-2 border-l pl-4">
                    {row.updates.map((u, i) => (
                      <li key={i} className="text-sm">
                        <RichText value={u.text} className="text-foreground" />
                        <p className="text-xs text-muted-foreground">
                          {u.byName} · {formatDateTime(u.at)}
                        </p>
                      </li>
                    ))}
                  </ol>
                )}
              </section>

              {live && (
                <section aria-label="Follow up" className="space-y-3 rounded-xl border p-4">
                  <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                    <FormField id="qc-assignee" label={c.assigneeId ? "Reassign to" : "Assign to"}>
                      <ChoiceSelect id="qc-assignee" value={assignee} onChange={setAssignee} placeholder="Choose a staff member" options={staff.map((s) => ({ value: s.id, label: `${s.name} · ${s.title}` }))} />
                    </FormField>
                    <Button variant="outline" disabled={!assignee} onClick={() => run(() => assignQualityCase(c.id, assignee), () => setAssignee(""))}>
                      Assign
                    </Button>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                    <FormField id="qc-note" label="Add a note">
                      <RichTextEditor id="qc-note" rows={2} value={note} onValueChange={(v) => setNote(v)} placeholder="For example: spoke to the ward manager, staffing gap on Saturday" />
                    </FormField>
                    <Button variant="outline" disabled={richTextLength(note) === 0} onClick={() => run(() => addQualityCaseNote(c.id, note), () => setNote(""))}>
                      Add note
                    </Button>
                  </div>
                  <div className="flex justify-end">
                    <Button onClick={() => setClosing(true)}>Close case</Button>
                  </div>
                </section>
              )}
              {error && (
                <Alert variant="destructive">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
      <ReasonDialog
        open={closing}
        title="Close this case?"
        description="Write what was found and what was done. The case stays on record with its history."
        confirmLabel="Close case"
        placeholder="For example: floor sign added to every ward bathroom; staff reminded at handover"
        onConfirm={(outcome) => {
          if (c) closeQualityCase(c.id, outcome);
          setClosing(false);
        }}
        onClose={() => setClosing(false)}
      />
    </>
  );
}
