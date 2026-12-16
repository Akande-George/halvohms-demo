"use client";

import { useState } from "react";
import { advanceTrip, cancelAmbulanceCall, closeWithoutTransport, CREW_ROLE_LABEL, PRIORITY_LABEL, TRIP_STATUS_LABEL, type TripRow } from "@/lib/data";
import { can } from "@/lib/permissions";
import { useSession } from "@/lib/hooks/use-data";
import { formatTime } from "@/lib/utils/time";
import { richTextToPlain } from "@/lib/utils/rich-text";
import { StatusBadge } from "@/components/atoms/status-badge";
import { ReasonDialog } from "@/components/organisms/reason-dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RichText } from "@/components/ui/rich-text";
import { CrewCarePanel } from "./crew-care-panel";
import { HandoverDialog } from "./handover-dialog";
import { PRIORITY_TONE, statusTone } from "./trip-tone";

const CARE_LABEL = { vitals: "Vitals", treatment: "Care", medicine: "Medicine" } as const;

/**
 * One call: the timeline, the crew's care record, and the actions this person
 * may take (send, move on, record care, hand over, close at the scene, cancel).
 */
export function TripDialog({ row, onDispatch, onClose }: { row: TripRow | null; onDispatch: (row: TripRow) => void; onClose: () => void }) {
  const { user } = useSession();
  const [error, setError] = useState("");
  const [reasonFor, setReasonFor] = useState<"cancel" | "no-transport" | null>(null);
  const [handingOver, setHandingOver] = useState(false);
  if (!row || !user) return null;
  const t = row.trip;
  const place = row.crew.find((c) => c.id === user.id);
  const clinicalCrew = !!place && place.role !== "driver";
  const dispatcher = can(user.role, "ambulance", "create");
  const careOpen = ["on-scene", "transporting", "arrived"].includes(t.tripStatus);
  const nameOf = (id: string) => row.crew.find((c) => c.id === id)?.name ?? "Dispatcher";

  const run = (action: () => unknown) => {
    try {
      action();
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <>
      <Dialog open={!reasonFor && !handingOver} onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="max-h-[92svh] overflow-y-auto rounded-2xl sm:max-w-2xl">
          <DialogHeader>
            {/* A title is one line, so no formatting */}
            <DialogTitle>{richTextToPlain(t.complaint)}</DialogTitle>
            <DialogDescription>
              {t.reference} · {t.address}
              {t.landmark && ` (${t.landmark})`} · caller {t.callerName}, {t.callerPhone}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-2">
            <StatusBadge tone={PRIORITY_TONE[t.priority]}>{PRIORITY_LABEL[t.priority]}</StatusBadge>
            <StatusBadge tone={statusTone(t.tripStatus)} dot={false}>
              {TRIP_STATUS_LABEL[t.tripStatus]}
            </StatusBadge>
            <StatusBadge tone="neutral" dot={false}>
              {row.patientName ?? row.casualtyText}
            </StatusBadge>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <section aria-labelledby="trip-crew" className="rounded-xl border p-4 text-sm">
              <h3 id="trip-crew" className="mb-2 text-xs font-medium text-muted-foreground">
                Ambulance and crew
              </h3>
              {row.ambulance ? (
                <p className="mb-2 font-medium">
                  {row.ambulance.callSign} · {row.ambulance.type} · {row.ambulance.plateNumber}
                </p>
              ) : (
                <p className="text-muted-foreground">No ambulance sent yet.</p>
              )}
              <ul className="space-y-1">
                {row.crew.map((c) => (
                  <li key={c.id} className="flex justify-between gap-2">
                    <span className="text-muted-foreground">{CREW_ROLE_LABEL[c.role]}</span>
                    <span className="text-right font-medium">{c.name}</span>
                  </li>
                ))}
              </ul>
            </section>
            <section aria-labelledby="trip-times" className="rounded-xl border p-4 text-sm">
              <h3 id="trip-times" className="mb-2 text-xs font-medium text-muted-foreground">
                Timeline
              </h3>
              <ol className="space-y-1">
                {t.timeline.map((s, i) => (
                  <li key={i} className="flex justify-between gap-2">
                    <span>{TRIP_STATUS_LABEL[s.status]}</span>
                    <span className="tabular-nums text-muted-foreground">{formatTime(s.at)}</span>
                  </li>
                ))}
              </ol>
              {row.responseMinutes !== undefined && <p className="mt-2 text-xs text-muted-foreground">At the scene {row.responseMinutes} min after the call.</p>}
            </section>
          </div>

          <section aria-labelledby="trip-care" className="space-y-2">
            <h3 id="trip-care" className="text-sm font-semibold">
              Care on the way
            </h3>
            {t.care.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing recorded yet.</p>
            ) : (
              <ol className="space-y-1.5 border-l pl-4 text-sm">
                {t.care.map((e, i) => (
                  <li key={i}>
                    <span className="font-medium">{CARE_LABEL[e.kind]}:</span> {e.text}
                    <span className="block text-xs text-muted-foreground">
                      {formatTime(e.at)} · {nameOf(e.by)}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </section>
          {clinicalCrew && careOpen && <CrewCarePanel tripId={t.id} canGiveMedicines={can(user.role, "prehospital-care", "approve")} />}
          {/* Typed in the ReasonDialog's rich text editor */}
          {t.outcomeReason && <RichText value={t.outcomeReason} className="rounded-lg bg-muted/60 px-3 py-2 text-sm" />}
          {t.handover && (
            <div className="rounded-lg bg-success-tint px-3 py-2 text-sm text-success-foreground">
              Handed over: <RichText value={t.handover.summary} />
            </div>
          )}

          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <DialogFooter className="flex-wrap gap-2">
            {dispatcher && ["awaiting-dispatch", "dispatched"].includes(t.tripStatus) && (
              <Button variant="ghost" className="text-destructive-foreground" onClick={() => setReasonFor("cancel")}>
                Cancel call
              </Button>
            )}
            {clinicalCrew && t.tripStatus === "on-scene" && (
              <Button variant="outline" onClick={() => setReasonFor("no-transport")}>
                Close at the scene
              </Button>
            )}
            {dispatcher && t.tripStatus === "awaiting-dispatch" && <Button onClick={() => onDispatch(row)}>Send ambulance</Button>}
            {row.nextStep && (place || dispatcher) && <Button onClick={() => run(() => advanceTrip(t.id))}>{row.nextStep}</Button>}
            {clinicalCrew && t.tripStatus === "arrived" && <Button onClick={() => setHandingOver(true)}>Hand over patient</Button>}
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ReasonDialog
        open={!!reasonFor}
        title={reasonFor === "cancel" ? "Cancel this call?" : "Close without taking the patient in?"}
        description={reasonFor === "cancel" ? "The call is kept with your reason and the ambulance is freed." : "For example: treated at the scene, refused to come, or confirmed dead at the scene. The ambulance is freed."}
        confirmLabel={reasonFor === "cancel" ? "Cancel call" : "Close trip"}
        placeholder={reasonFor === "cancel" ? "For example: family drove the patient in" : "For example: low blood sugar corrected, fully alert, family to bring him to clinic"}
        onConfirm={(reason) => {
          if (reasonFor === "cancel") cancelAmbulanceCall(t.id, reason);
          else closeWithoutTransport(t.id, reason);
          setReasonFor(null);
        }}
        onClose={() => setReasonFor(null)}
      />
      <HandoverDialog row={handingOver ? row : null} canSearchPatients={can(user.role, "patients", "view")} onClose={() => setHandingOver(false)} onDone={onClose} />
    </>
  );
}
