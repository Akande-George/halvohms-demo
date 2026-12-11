"use client";

import { useState } from "react";
import { CREW_ROLE_LABEL, dispatchAmbulance, getDispatchOptions, PRIORITY_LABEL, type TripRow } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import { CheckRow } from "@/components/molecules/check-row";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { FormField } from "@/components/molecules/form-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/**
 * Send an ambulance: choose a free ambulance and its crew. The data layer
 * checks the rules (a driver, a paramedic or EMT, and for red calls a
 * paramedic and an advanced ambulance).
 */
export function DispatchDialog({ row, onClose }: { row: TripRow | null; onClose: () => void }) {
  const tripId = row?.trip.id;
  const { data } = useData(() => (tripId ? getDispatchOptions(tripId) : null), [tripId]);
  const [ambulanceId, setAmbulanceId] = useState("");
  const [crew, setCrew] = useState<string[]>([]);
  const [error, setError] = useState("");

  function close() {
    setAmbulanceId("");
    setCrew([]);
    setError("");
    onClose();
  }
  function send() {
    if (!tripId) return;
    if (!ambulanceId) return setError("Choose an ambulance.");
    try {
      dispatchAmbulance(tripId, ambulanceId, crew);
      close();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const toggle = (id: string, on: boolean) => setCrew((c) => (on ? [...c, id] : c.filter((x) => x !== id)));

  return (
    <Dialog open={!!row} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-h-[92svh] overflow-y-auto rounded-2xl sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Send an ambulance</DialogTitle>
          <DialogDescription>
            {row && `${row.trip.reference} · ${PRIORITY_LABEL[row.trip.priority]} · ${row.trip.address}`}
          </DialogDescription>
        </DialogHeader>
        {data && data.ambulances.length === 0 && (
          <Alert variant="destructive">
            <AlertDescription>No ambulance is free at this facility right now.</AlertDescription>
          </Alert>
        )}
        <FormField id="dispatch-ambulance" label="Ambulance" hint="ALS ambulances carry a paramedic kit; red calls need one.">
          <ChoiceSelect
            id="dispatch-ambulance"
            value={ambulanceId}
            onChange={setAmbulanceId}
            placeholder="Choose a free ambulance"
            options={(data?.ambulances ?? []).map((a) => ({ value: a.id, label: `${a.callSign} · ${a.type === "ALS" ? "Advanced (ALS)" : "Basic (BLS)"} · ${a.plateNumber}` }))}
          />
        </FormField>
        <fieldset className="space-y-2">
          <legend className="mb-1 text-sm font-medium">Crew</legend>
          {data?.crew.length === 0 && <p className="text-sm text-muted-foreground">Every crew member is out on a call.</p>}
          {data?.crew.map((c) => (
            <CheckRow key={c.id} id={`crew-${c.id}`} label={c.name} description={CREW_ROLE_LABEL[c.role]} checked={crew.includes(c.id)} onChange={(on) => toggle(c.id, on)} />
          ))}
        </fieldset>
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={close}>
            Not now
          </Button>
          <Button onClick={send}>Send ambulance</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
