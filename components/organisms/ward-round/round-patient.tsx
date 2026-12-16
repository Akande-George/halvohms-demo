"use client";

import Link from "next/link";
import { ClipboardPen, FileText, FlaskConical, NotebookPen, Pill, Stethoscope, TriangleAlert } from "lucide-react";
import type { RoundPatient } from "@/lib/data";
import { cn } from "@/lib/utils/cn";
import { richTextToPlain } from "@/lib/utils/rich-text";
import { formatDate, formatDateTime, formatTime } from "@/lib/utils/time";
import { CodeChip } from "@/components/atoms/code-chip";
import { StatusBadge } from "@/components/atoms/status-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { RichText } from "@/components/ui/rich-text";
import { JobList } from "./job-list";
import { NewsCard } from "./news-card";
import { ReviewCard } from "./review-card";
import { TrendTable } from "./trend-table";

const STAGE = { ordered: "Ordered", "sample-collected": "Sample taken", "in-progress": "In the lab", resulted: "Awaiting sign-off", authorised: "Done", cancelled: "Cancelled" } as const;
const FLAG = { H: "High", L: "Low", HH: "Critical high", LL: "Critical low", A: "Abnormal", N: "" } as const;

/** One patient on the round: everything the team needs at the bedside, then the review. */
export function RoundPatientView({ p, canReview, canTick, onReview }: { p: RoundPatient; canReview: boolean; canTick: boolean; onReview: () => void }) {
  return (
    <div className="space-y-4">
      <Card className="shadow-soft gap-3 p-5 ring-border">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Bed {p.bedLabel}</p>
            <h2 className="text-xl font-semibold tracking-tight">
              <Link href={`/patients/${p.patient.id}`} className="hover:text-primary">
                {p.patient.name}
              </Link>
            </h2>
            <p className="text-sm text-muted-foreground">
              {p.patient.age} years · {p.patient.gender === "female" ? "Female" : "Male"}
              {p.patient.mrn && (
                <>
                  {" "}
                  · <span className="font-mono text-xs">{p.patient.mrn}</span>
                </>
              )}{" "}
              · Day {p.day}, admitted {formatDate(p.admittedAt)} · Under {p.attending || "no named doctor"}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {canReview && (
              <Button onClick={onReview}>
                <ClipboardPen aria-hidden /> {p.todayReview ? "Add another review" : "Record review"}
              </Button>
            )}
            <Button variant="outline" asChild>
              <Link href={`/wards/${p.encounterId}`}>
                <FileText aria-hidden /> Ward page
              </Link>
            </Button>
            {canReview && (
              <Button variant="outline" asChild>
                <Link href={`/consultation/${p.encounterId}`}>
                  <Stethoscope aria-hidden /> Orders and prescribing
                </Link>
              </Button>
            )}
          </div>
        </div>
        {p.allergies.length > 0 && (
          <p className="flex items-start gap-2 rounded-lg bg-destructive-tint px-3 py-2 text-sm font-medium text-destructive-foreground">
            <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" /> Allergies: {p.allergies.join("; ")}
          </p>
        )}
        <div className="flex flex-wrap gap-1.5">
          <span className="text-sm">
            <span className="text-muted-foreground">Admitted with:</span> {p.reason}
          </span>
          {p.diagnoses.map((d) => (
            <span key={d.code} className="inline-flex items-center gap-1 text-sm">
              <CodeChip>{d.code}</CodeChip> {d.display}
              {d.provisional && <span className="text-xs text-muted-foreground">(provisional)</span>}
            </span>
          ))}
        </div>
        {p.flags.length > 0 && (
          <ul className="flex flex-wrap gap-1.5" aria-label="Things to notice">
            {p.flags.map((f) => (
              <li key={f.label}>
                <StatusBadge tone={f.tone}>{f.label}</StatusBadge>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <NewsCard news={p.news} />
        <Section title="Vital signs trend" icon={NotebookPen}>
          <TrendTable trend={p.trend} />
        </Section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Since the last round" icon={ClipboardPen}>
          {p.lastReview ? (
            <ReviewCard review={p.lastReview} title={`Review on ${formatDate(p.lastReview.reviewedAt)}`} canTick={canTick} />
          ) : (
            <p className="text-sm text-muted-foreground">No earlier ward round review in this stay.</p>
          )}
          {p.openJobs.filter((j) => j.reviewId !== p.lastReview?.id && j.reviewId !== p.todayReview?.id).length > 0 && (
            <div className="mt-3">
              <h3 className="mb-1.5 text-xs font-medium text-muted-foreground">Older jobs still open</h3>
              {p.openJobs
                .filter((j) => j.reviewId !== p.lastReview?.id && j.reviewId !== p.todayReview?.id)
                .map((j) => (
                  <JobList key={j.job.id} reviewId={j.reviewId} jobs={[j.job]} canTick={canTick} idPrefix={`old-${j.reviewId}`} />
                ))}
            </div>
          )}
        </Section>
        <Section title="Nursing notes, last 24 hours" icon={NotebookPen}>
          {p.notes.length === 0 ? (
            <p className="text-sm text-muted-foreground">No nursing notes in the last 24 hours.</p>
          ) : (
            <ul className="space-y-3">
              {p.notes.map((n) => (
                <li key={n.at} className="text-sm">
                  <p className="text-xs text-muted-foreground">
                    {formatDateTime(n.at)} · {n.shift} shift · {n.author}
                  </p>
                  <RichText value={n.text} />
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Medications" icon={Pill}>
          {p.medicines.length === 0 ? (
            <p className="text-sm text-muted-foreground">No active prescriptions in this stay.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">Medications and doses in the last 24 hours</caption>
                <thead>
                  <tr className="text-left text-xs text-muted-foreground">
                    <th scope="col" className="py-1 pr-2 font-medium">
                      Medicine
                    </th>
                    <th scope="col" className="px-2 py-1 text-right font-medium">
                      Given 24 h
                    </th>
                    <th scope="col" className="px-2 py-1 text-right font-medium">
                      Not given
                    </th>
                    <th scope="col" className="py-1 pl-2 text-right font-medium">
                      Overdue
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {p.medicines.map((m) => (
                    <tr key={m.name + m.instruction} className="border-t">
                      <td className="py-1.5 pr-2">
                        <span className="block font-medium">{m.name}</span>
                        <span className="block text-xs text-muted-foreground">{m.instruction}</span>
                      </td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{m.given24h}</td>
                      <td className={cn("px-2 py-1.5 text-right tabular-nums", m.missed24h > 0 && "font-semibold text-warning-foreground")}>{m.missed24h}</td>
                      <td className={cn("py-1.5 pl-2 text-right tabular-nums", m.overdue > 0 && "font-semibold text-destructive-foreground")}>{m.overdue}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {p.missedDoses.length > 0 && (
            <ul className="mt-3 space-y-1 rounded-lg bg-warning-tint px-3 py-2 text-sm text-warning-foreground">
              {p.missedDoses.map((d) => (
                <li key={d.drug + d.at}>
                  <span className="font-medium">{d.drug}</span> at {formatTime(d.at)}: {d.status}
                  {/* One line per missed dose, so the note is shown as plain text */}
                  {d.note && `. ${richTextToPlain(d.note)}`}
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section title="Results and tests" icon={FlaskConical}>
          {p.results.length === 0 && p.pending.length === 0 ? (
            <p className="text-sm text-muted-foreground">No lab results or tests waiting in this stay.</p>
          ) : (
            <>
              {p.results.length > 0 && (
                <ul className="space-y-1 text-sm">
                  {p.results.map((r) => (
                    <li key={r.name} className="flex flex-wrap items-baseline justify-between gap-2">
                      <span>{r.name}</span>
                      <span className={cn("tabular-nums", r.flag && "font-semibold text-destructive-foreground")}>
                        {r.value} {r.unit}
                        {r.flag && ` (${FLAG[r.flag as keyof typeof FLAG] || r.flag})`}
                        <span className="ml-2 text-xs font-normal text-muted-foreground">{formatDate(r.at)}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {p.pending.length > 0 && (
                <div className={p.results.length ? "mt-3 border-t pt-3" : undefined}>
                  <h3 className="mb-1 text-xs font-medium text-muted-foreground">Waiting for</h3>
                  <ul className="space-y-1 text-sm">
                    {p.pending.map((t) => (
                      <li key={t.name + t.at} className="flex justify-between gap-2">
                        <span>
                          {t.name} <span className="text-xs text-muted-foreground">({t.kind === "lab" ? "lab" : "imaging"})</span>
                        </span>
                        <StatusBadge tone={t.stage === "resulted" ? "info" : "neutral"}>{STAGE[t.stage as keyof typeof STAGE]}</StatusBadge>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </Section>
      </div>

      {p.todayReview && <ReviewCard review={p.todayReview} title="Today's review" canTick={canTick} />}
    </div>
  );
}

function Section({ title, icon: Icon, children }: { title: string; icon: typeof Pill; children: React.ReactNode }) {
  return (
    <Card className="shadow-soft gap-3 p-4 ring-border">
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <Icon aria-hidden className="size-4 text-primary" /> {title}
      </h3>
      <div>{children}</div>
    </Card>
  );
}
