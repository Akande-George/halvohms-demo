"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, HeartPulse, Stethoscope, UserPlus, Users } from "lucide-react";
import { getFacility, getQueueBoard, startConsultation, type QueueCard, type QueueStage } from "@/lib/data";
import { useData, useSession } from "@/lib/hooks/use-data";
import { can } from "@/lib/permissions";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { PageHeader } from "@/components/molecules/page-header";
import { QueueTicket } from "@/components/molecules/queue-ticket";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { PointOfCareDialog, type PointOfCareTarget } from "@/components/organisms/lab/point-of-care-dialog";
import { ReferralDialog } from "./referral-dialog";
import { TriageDialog } from "./triage-dialog";
import { WalkInDialog } from "./walk-in-dialog";

const COLUMNS: { stage: QueueStage; title: string; hint: string; icon: typeof Users }[] = [
  { stage: "waiting", title: "Waiting for vital signs", hint: "Checked in, not yet seen by a nurse", icon: Users },
  { stage: "triaged", title: "Ready for doctor", hint: "Vital signs taken", icon: HeartPulse },
  { stage: "with-doctor", title: "With doctor", hint: "In consultation", icon: Stethoscope },
];

/**
 * Today's outpatient queue as a board. Patients move left to right:
 * check-in → triage (nurse) → consultation (doctor) → finished.
 * Each role sees only the buttons it may use.
 */
export function QueueBoard() {
  const router = useRouter();
  const { user, session } = useSession();
  const scope = session?.activeFacility ?? "all";
  const isClinician = user?.role === "doctor" || user?.role === "specialist";
  const [mineOnly, setMineOnly] = useState(false);
  const { data: cards, error } = useData(() => getQueueBoard({ scope, practitionerId: mineOnly && user ? user.id : undefined }), [scope, mineOnly, user?.id]);
  const [triage, setTriage] = useState<QueueCard | null>(null);
  const [refer, setRefer] = useState<QueueCard | null>(null);
  const [quickTest, setQuickTest] = useState<PointOfCareTarget | null>(null);
  const [walkIn, setWalkIn] = useState(false);
  const [actionError, setActionError] = useState<Error | null>(null);
  if (!user) return null;

  const oneFacility = scope !== "all";
  const canAdd = oneFacility && can(user, "queue", "create") && can(user, "appointments", "view");
  const canTriage = can(user, "vitals", "create") && can(user, "encounters", "update");
  const canConsult = can(user, "clinical-notes", "update");
  const canQuickTest = can(user, "vitals", "create");

  // Call the patient in, then open the consultation screen
  const callIn = (id: string) => {
    try {
      startConsultation(id);
      router.push(`/consultation/${id}`);
    } catch (e) {
      setActionError(e as Error);
    }
  };

  function actionsFor(card: QueueCard) {
    const id = card.encounter.id;
    // A bedside test (malaria RDT, glucose, dipstick) can be done at any stage of the visit
    const chart = (
      <>
        {canQuickTest && (
          <Button size="sm" variant="outline" onClick={() => setQuickTest({ encounterId: id, patientName: card.patient.name })}>
            Quick test
          </Button>
        )}
        <Button asChild variant="ghost" size="sm">
          <Link href={`/patients/${card.patient.id}`}>Chart</Link>
        </Button>
      </>
    );
    if (card.stage === "waiting") {
      return (
        <>
          {canTriage && (
            <Button size="sm" onClick={() => setTriage(card)}>
              Take vitals
            </Button>
          )}
          {canConsult && (
            <Button size="sm" variant="outline" onClick={() => callIn(id)}>
              See now
            </Button>
          )}
          {chart}
        </>
      );
    }
    if (card.stage === "triaged") {
      return (
        <>
          {canConsult && (
            <Button size="sm" onClick={() => callIn(id)}>
              Call in
            </Button>
          )}
          {chart}
        </>
      );
    }
    return (
      <>
        {canConsult && (
          <>
            <Button asChild size="sm">
              <Link href={`/consultation/${id}`}>Continue</Link>
            </Button>
            <Button size="sm" variant="outline" onClick={() => setRefer(card)}>
              Refer
            </Button>
          </>
        )}
        {chart}
      </>
    );
  }

  const where = oneFacility ? getFacility(scope).name : "all your facilities";

  return (
    <>
      <PageHeader
        title="Today's queue"
        description={`Outpatients checked in at ${where}. Emergencies go to the top.`}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/appointments">
                <CalendarDays aria-hidden /> Appointments
              </Link>
            </Button>
            {canAdd && (
              <Button onClick={() => setWalkIn(true)}>
                <UserPlus aria-hidden /> Walk-in
              </Button>
            )}
          </>
        }
      />

      {isClinician && (
        <div className="mb-4 flex items-center gap-2">
          <Switch id="mine-only" checked={mineOnly} onCheckedChange={setMineOnly} />
          <Label htmlFor="mine-only">Only my patients</Label>
        </div>
      )}
      {actionError && (
        <div className="mb-4">
          <ErrorState error={actionError} />
        </div>
      )}

      {error ? (
        <ErrorState error={error} />
      ) : !cards ? (
        <QueueSkeleton />
      ) : (
        <div className="grid gap-4 md:grid-cols-3">
          {COLUMNS.map((col) => {
            const inColumn = cards.filter((c) => c.stage === col.stage);
            return (
              <section key={col.stage} aria-labelledby={`col-${col.stage}`} className="flex min-w-0 flex-col gap-3 rounded-2xl bg-muted/50 p-3">
                <header className="flex items-start justify-between gap-2 px-1">
                  <div>
                    <h2 id={`col-${col.stage}`} className="flex items-center gap-2 text-sm font-semibold">
                      <col.icon aria-hidden className="size-4 text-primary" /> {col.title}
                    </h2>
                    <p className="text-xs text-muted-foreground">{col.hint}</p>
                  </div>
                  <span className="grid h-6 min-w-6 place-items-center rounded-full bg-card px-2 text-xs font-semibold tabular-nums ring-1 ring-border" aria-label={`${inColumn.length} patients`}>
                    {inColumn.length}
                  </span>
                </header>
                {inColumn.length === 0 ? (
                  <Card className="py-0 ring-border">
                    <EmptyState icon={col.icon} title="No one here" />
                  </Card>
                ) : (
                  inColumn.map((card) => <QueueTicket key={card.encounter.id} card={card} actions={actionsFor(card)} />)
                )}
              </section>
            );
          })}
        </div>
      )}

      <TriageDialog card={triage} onClose={() => setTriage(null)} />
      <PointOfCareDialog target={quickTest} onClose={() => setQuickTest(null)} />
      <ReferralDialog
        subject={refer && { encounterId: refer.encounter.id, facilityId: refer.appointment.facilityId, patientName: refer.patient.name, patientAge: refer.patient.age, complaint: refer.encounter.reason }}
        onClose={() => setRefer(null)}
      />
      {canAdd && <WalkInDialog open={walkIn} onClose={() => setWalkIn(false)} />}
    </>
  );
}

export function QueueSkeleton() {
  return (
    <div className="grid gap-4 md:grid-cols-3" aria-busy="true" aria-label="Loading queue">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-80 animate-pulse rounded-2xl bg-muted" />
      ))}
    </div>
  );
}
