"use client";

import { useState } from "react";
import { getInjectionCourses, SITE_LABEL, stopInjectionCourse, type InjectionCourseView } from "@/lib/data";
import { can } from "@/lib/permissions";
import { useData, useSession } from "@/lib/hooks/use-data";
import { richTextToPlain } from "@/lib/utils/rich-text";
import { addDays, formatDate, formatDateTime, lagosDate } from "@/lib/utils/time";
import { StatusBadge } from "@/components/atoms/status-badge";
import { PanelCard } from "@/components/molecules/panel-card";
import { Button } from "@/components/ui/button";
import { RichText } from "@/components/ui/rich-text";
import { ReasonDialog } from "../reason-dialog";
import { DOSE_STATE } from "./dose-tone";
import { InjectionCalendar } from "./injection-calendar";
import { RecordInjectionDialog, type InjectionToGive } from "./record-injection-dialog";

/** One course: summary, calendar and the list of doses with who gave each one. */
function CourseCard({ view, patientName, canGive, canStop, onGive, onStop }: { view: InjectionCourseView; patientName: string; canGive: boolean; canStop: boolean; onGive: (item: InjectionToGive) => void; onStop: () => void }) {
  const { request, course, doses, next } = view;
  const ended = request.requestStatus === "completed" || request.requestStatus === "cancelled";
  const medication = `${request.genericName} ${request.dose} ${request.route}`;
  // The next dose can be given when it is due, missed, or up to 2 days early
  const giveable = next && (next.state === "due" || next.state === "missed" || next.dose.scheduledDate <= addDays(lagosDate(), 2));
  return (
    <article className="space-y-3 rounded-xl border p-4" aria-label={`${request.genericName} injection course`}>
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold">
            {request.genericName} {request.dose} {request.route}
          </h3>
          <p className="text-sm text-muted-foreground">
            {course.doses} injections, {request.frequency.toLowerCase()} · from {formatDate(course.firstDate)} · prescribed by {view.prescriberName}
          </p>
          {request.instructions && <RichText value={request.instructions} className="text-sm" />}
        </div>
        <StatusBadge tone={ended ? "neutral" : "ok"}>{request.requestStatus === "completed" ? "Course finished" : request.requestStatus === "cancelled" ? "Course stopped" : `${view.given} of ${course.doses} given`}</StatusBadge>
        {view.missed > 0 && <StatusBadge tone="danger">{view.missed} missed</StatusBadge>}
      </div>
      <div className="grid gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <InjectionCalendar doses={doses} />
        <div className="min-w-0 space-y-2">
          {!ended && next && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg bg-muted/60 px-3 py-2 text-sm">
              <span>
                Next: dose {next.dose.doseNumber} on {formatDate(next.dose.scheduledDate)}
              </span>
              <StatusBadge tone={DOSE_STATE[next.state].tone}>{DOSE_STATE[next.state].label}</StatusBadge>
              {canGive && giveable && (
                <Button size="sm" className="ml-auto" onClick={() => onGive({ dose: next.dose, patientName, medication, totalDoses: course.doses })}>
                  Record injection
                </Button>
              )}
            </div>
          )}
          <ol className="max-h-72 divide-y overflow-y-auto rounded-lg border text-sm">
            {doses.map((row) => (
              <li key={row.dose.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
                <span className="w-16 shrink-0 font-medium">Dose {row.dose.doseNumber}</span>
                <span className="w-24 shrink-0 text-muted-foreground">{formatDate(row.dose.scheduledDate)}</span>
                <StatusBadge tone={DOSE_STATE[row.state].tone}>{DOSE_STATE[row.state].label}</StatusBadge>
                {row.state === "given" && (
                  <span className="min-w-0 basis-full text-xs text-muted-foreground sm:basis-auto">
                    {formatDateTime(row.dose.givenAt)} by {row.givenByName} · {row.dose.site ? SITE_LABEL[row.dose.site] : ""}
                    {/* A one-line summary, so the note is shown as plain text */}
                    {row.dose.note ? ` · ${richTextToPlain(row.dose.note)}` : ""}
                  </span>
                )}
                {row.state === "cancelled" && row.dose.cancelReason && <span className="text-xs text-muted-foreground">{richTextToPlain(row.dose.cancelReason)}</span>}
              </li>
            ))}
          </ol>
          {canStop && !ended && (
            <Button variant="outline" size="sm" onClick={onStop}>
              Stop course
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}

/** Clinic injection courses for one patient, on the Medications tab. */
export function InjectionCourses({ patientId, patientName }: { patientId: string; patientName: string }) {
  const { user } = useSession();
  const { data: courses = [] } = useData(() => getInjectionCourses(patientId), [patientId]);
  const [giving, setGiving] = useState<InjectionToGive | null>(null);
  const [stopping, setStopping] = useState<InjectionCourseView | null>(null);
  if (!user || courses.length === 0) return null;
  return (
    <PanelCard title="Injection courses" description="Injections given at the clinic, with who gave each one">
      <div className="space-y-4 px-5 pb-5">
        {courses.map((view) => (
          <CourseCard
            key={view.request.id}
            view={view}
            patientName={patientName}
            canGive={can(user, "medication-administration", "create")}
            canStop={can(user, "prescriptions", "update")}
            onGive={setGiving}
            onStop={() => setStopping(view)}
          />
        ))}
      </div>
      <RecordInjectionDialog item={giving} onClose={() => setGiving(null)} />
      <ReasonDialog
        open={!!stopping}
        title="Stop this injection course?"
        description="The injections still to come are cancelled. Those already given stay on the record."
        confirmLabel="Stop course"
        placeholder="For example: haemoglobin now 11.5 g/dL, no longer needed"
        onConfirm={(reason) => stopInjectionCourse(stopping!.request.id, reason)}
        onClose={() => setStopping(null)}
      />
    </PanelCard>
  );
}
