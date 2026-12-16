"use client";

import { PERMANENT_NOTE, SummaryList, useConfirm } from "@/components/molecules/confirm-provider";
import { useState } from "react";
import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { cancelOperation, completeOperation, cosignOperation, postponeOperation, postponeSchema, setChecklistItem, startOperation, TEAM_ROLE_LABEL, type TheatreRow } from "@/lib/data";
import { useSession } from "@/lib/hooks/use-data";
import { formatDateTime, formatTime, lagosDate, lagosToIso } from "@/lib/utils/time";
import { CheckRow } from "@/components/molecules/check-row";
import { FormField } from "@/components/molecules/form-field";
import { InfoList } from "@/components/molecules/info-list";
import { ReasonDialog } from "@/components/organisms/reason-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { RichText } from "@/components/ui/rich-text";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import { STATUS } from "./status";

/**
 * One operation: team, pre-op checklist → start → post-op checklist and
 * theatre notes → complete (the fee goes on the bill). Move or cancel with a reason.
 */
export function OperationDialog({ row, canUpdate, onClose }: { row: TheatreRow | null; canUpdate: boolean; onClose: () => void }) {
  const [note, setNote] = useState("");
  const { user } = useSession();
  const confirm = useConfirm();
  const [error, setError] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [moving, setMoving] = useState(false);
  const [move, setMove] = useState({ date: "", time: "", reason: "" });
  const [moveErrors, setMoveErrors] = useState<Record<string, string>>({});

  function close() {
    setNote("");
    setError("");
    setMoving(false);
    setMoveErrors({});
    onClose();
  }
  const run = (action: () => unknown) => {
    try {
      action();
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  };

  if (!row) return null;
  const b = row.booking;
  const scheduled = b.bookingStatus === "scheduled";
  const inTheatre = b.bookingStatus === "in-theatre";

  function saveMove() {
    const parsed = postponeSchema.safeParse(move);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      return setMoveErrors(next);
    }
    try {
      postponeOperation(b.id, lagosToIso(parsed.data.date, parsed.data.time), parsed.data.reason);
      close();
    } catch (e) {
      setMoveErrors({ form: (e as Error).message });
    }
  }

  return (
    <>
      <Dialog open={!!row && !cancelling} onOpenChange={(o) => !o && close()}>
        <DialogContent className="max-h-[92vh] overflow-y-auto rounded-2xl sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{row.procedure.name}</DialogTitle>
            <DialogDescription>
              {b.theatreName}, {formatDateTime(b.scheduledStart)} to {formatTime(row.end)} · {STATUS[b.bookingStatus].label}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border p-4">
              <InfoList
                items={[
                  { label: "Patient", value: <Link href={`/patients/${row.patient.id}`} className="font-medium hover:text-primary">{`${row.patient.name}, ${row.patient.age} y`}</Link> },
                  { label: "Procedure code", value: `${row.procedure.system} ${row.procedure.code}` },
                  { label: "Facility", value: row.facilityName },
                ]}
              />
            </div>
            <div className="rounded-xl border p-4">
              <p className="mb-2 text-xs font-medium text-muted-foreground">Surgical team</p>
              {row.cosignText && (
                <p className={b.cosign?.status === "pending" ? "mb-2 text-xs font-medium text-warning-foreground" : "mb-2 text-xs text-muted-foreground"}>
                  Led by a resident. {row.cosignText}.
                </p>
              )}
              <ul className="space-y-1 text-sm">
                {row.team.map((t) => (
                  <li key={t.practitionerId + t.role} className="flex justify-between gap-2">
                    <span className="text-muted-foreground">{TEAM_ROLE_LABEL[t.role]}</span>
                    <span className="text-right font-medium">{t.name}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          {row.clashes.length > 0 && (
            <p className="flex items-start gap-2 rounded-lg bg-warning-tint px-3 py-2 text-sm text-warning-foreground">
              <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" /> {row.clashes.join(" ")}
            </p>
          )}

          <section aria-labelledby="pre-op" className="space-y-2">
            <h3 id="pre-op" className="text-sm font-semibold">
              Pre-op checklist ({row.preDone} of {b.preOpChecklist.length})
            </h3>
            <div className="grid gap-2 sm:grid-cols-2">
              {b.preOpChecklist.map((item, i) => (
                <CheckRow key={item.label} id={`pre-${i}`} label={item.label} checked={item.done} disabled={!canUpdate || !scheduled} onChange={(v) => run(() => setChecklistItem(b.id, "pre", i, v))} />
              ))}
            </div>
          </section>

          {(inTheatre || b.bookingStatus === "completed") && (
            <section aria-labelledby="post-op" className="space-y-2">
              <h3 id="post-op" className="text-sm font-semibold">
                Post-op checklist ({row.postDone} of {b.postOpChecklist.length})
              </h3>
              <div className="grid gap-2 sm:grid-cols-2">
                {b.postOpChecklist.map((item, i) => (
                  <CheckRow key={item.label} id={`post-${i}`} label={item.label} checked={item.done} disabled={!canUpdate || !inTheatre} onChange={(v) => run(() => setChecklistItem(b.id, "post", i, v))} />
                ))}
              </div>
            </section>
          )}

          {inTheatre && canUpdate && (
            <FormField id="op-note" label="Theatre notes" hint="Findings, what was done, blood loss and the plan">
              <RichTextEditor id="op-note" rows={4} value={note} onValueChange={(v) => setNote(v)} placeholder="For example: Inflamed appendix removed through a gridiron incision. No perforation. Blood loss 50 mL. Oral fluids tonight." />
            </FormField>
          )}
          {b.operationNote && (
            <div className="rounded-xl bg-muted/50 p-4">
              <p className="mb-1 text-xs font-medium text-muted-foreground">Theatre notes</p>
              <RichText value={b.operationNote} className="text-sm" />
            </div>
          )}

          {moving && (
            <div className="space-y-3 rounded-xl border p-4">
              <div className="grid grid-cols-2 gap-3">
                <FormField id="mv-date" label="New date" error={moveErrors.date}>
                  <Input id="mv-date" type="date" min={lagosDate()} value={move.date} onChange={(e) => setMove({ ...move, date: e.target.value })} />
                </FormField>
                <FormField id="mv-time" label="New time" error={moveErrors.time}>
                  <Input id="mv-time" type="time" step={900} value={move.time} onChange={(e) => setMove({ ...move, time: e.target.value })} />
                </FormField>
              </div>
              <FormField id="mv-reason" label="Reason" error={moveErrors.reason}>
                <Input id="mv-reason" value={move.reason} onChange={(e) => setMove({ ...move, reason: e.target.value })} placeholder="For example: blood not yet cross-matched" />
              </FormField>
              {moveErrors.form && <p role="alert" className="text-sm text-destructive-foreground">{moveErrors.form}</p>}
              <div className="flex justify-end gap-2">
                <Button variant="outline" size="sm" onClick={() => setMoving(false)}>
                  Keep the time
                </Button>
                <Button size="sm" onClick={saveMove}>
                  Move operation
                </Button>
              </div>
            </div>
          )}

          {error && (
            <p role="alert" className="rounded-lg bg-destructive-tint px-3 py-2 text-sm text-destructive-foreground">
              {error}
            </p>
          )}
          {canUpdate && (scheduled || inTheatre) && (
            <DialogFooter className="gap-2 sm:justify-between">
              <div className="flex flex-wrap gap-2">
                <Button variant="ghost" className="text-destructive-foreground" onClick={() => setCancelling(true)}>
                  Cancel operation
                </Button>
                {scheduled && !moving && (
                  <Button variant="outline" onClick={() => setMoving(true)}>
                    Move
                  </Button>
                )}
              </div>
              {/* A resident-led operation needs the supervising attending's co-signature first */}
              {scheduled && b.cosign?.status === "pending" && user?.id === b.cosign.supervisorId && (
                <Button variant="outline" onClick={() => run(() => cosignOperation(b.id))}>
                  Co-sign
                </Button>
              )}
              {scheduled && (
                <Button onClick={() => run(() => startOperation(b.id))} disabled={b.cosign?.status === "pending"} title={b.cosign?.status === "pending" ? "Waiting for the attending to co-sign" : undefined}>
                  Patient in theatre
                </Button>
              )}
              {inTheatre && (
                <Button
                  onClick={async () => {
                    const ok = await confirm({
                      title: "Complete this operation?",
                      description: `${PERMANENT_NOTE} The theatre note below is saved with it.`,
                      confirmLabel: "Complete operation",
                      kind: "permanent",
                      details: <SummaryList rows={[["Theatre note", note.trim() ? <RichText value={note.trim()} /> : "None written"]]} />,
                    });
                    if (!ok) return;
                    run(() => {
                      completeOperation(b.id, note);
                      setNote("");
                    });
                  }}
                >
                  Complete operation
                </Button>
              )}
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>
      <ReasonDialog
        open={cancelling}
        title="Cancel this operation?"
        description="The booking is kept with your reason, and the theatre slot is freed."
        confirmLabel="Cancel operation"
        placeholder="For example: patient declined surgery"
        onConfirm={(reason) => {
          run(() => cancelOperation(b.id, reason));
          setCancelling(false);
        }}
        onClose={() => setCancelling(false)}
      />
    </>
  );
}
