"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { AlertTriangle, Baby, CalendarClock, HeartPulse, Plus, Stethoscope } from "lucide-react";
import { DELIVERY_MODE_LABEL, getFacility, getMaternityBoard, type BirthSummary, type LabourSummary, type PregnancySummary } from "@/lib/data";
import { useData, useSession } from "@/lib/hooks/use-data";
import { can } from "@/lib/permissions";
import { formatDate, formatDateTime } from "@/lib/utils/time";
import { RiskBadge } from "@/components/atoms/risk-badge";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { PageHeader } from "@/components/molecules/page-header";
import { StatTile } from "@/components/molecules/stat-tile";
import { BOARD_TAB, TabCount } from "@/components/molecules/tab-count";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BookPregnancyDialog } from "./book-pregnancy-dialog";

/**
 * The maternity unit at a glance: everyone in antenatal care (highest risk
 * first), women on the labour ward with partograph warnings, and births in
 * the last six weeks with links to the babies' records.
 */
export function MaternityBoard() {
  const { user, session } = useSession();
  const scope = session?.activeFacility ?? "all";
  const { data: board, error } = useData(() => getMaternityBoard(scope), [scope]);
  const [booking, setBooking] = useState(false);
  if (!user) return null;

  const where = scope !== "all" ? getFacility(scope).name : "all your facilities";
  // Booking needs one facility chosen in the switcher
  const canBook = can(user.role, "maternity", "create") && scope !== "all";

  return (
    <>
      <PageHeader
        title="Maternity"
        description={`Antenatal care, the labour ward and recent births at ${where}.`}
        actions={
          canBook && (
            <Button onClick={() => setBooking(true)}>
              <Plus aria-hidden /> Book a pregnancy
            </Button>
          )
        }
      />
      {error ? (
        <ErrorState error={error} />
      ) : !board ? (
        <BoardSkeleton />
      ) : (
        <>
          <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile label="In antenatal care" value={String(board.antenatal.length)} icon={Stethoscope} tone="brand" index={0} />
            <StatTile label="High risk" value={String(board.antenatal.filter((a) => a.risk.level === "high").length)} hint="Need consultant care" icon={AlertTriangle} tone="danger" index={1} />
            <StatTile label="In labour now" value={String(board.inLabour.length)} hint={`${board.inLabour.filter((l) => l.warnings.length).length} with a warning`} icon={HeartPulse} tone="warn" index={2} />
            <StatTile label="Births, last 6 weeks" value={String(board.births.length)} icon={Baby} tone="ok" index={3} />
          </div>
          <Tabs defaultValue={board.inLabour.some((l) => l.warnings.length) ? "labour" : "antenatal"} className="gap-4">
            <div className="scroll-quiet -m-1 overflow-x-auto overflow-y-hidden p-1">
              <TabsList className="h-11 rounded-xl bg-card p-1 shadow-soft ring-1 ring-border">
                <TabsTrigger value="antenatal" className={BOARD_TAB}>
                  Antenatal register <TabCount n={board.antenatal.length} />
                </TabsTrigger>
                <TabsTrigger value="labour" className={BOARD_TAB}>
                  Labour ward <TabCount n={board.inLabour.length} alert={board.inLabour.some((l) => l.warnings.length > 0)} />
                </TabsTrigger>
                <TabsTrigger value="births" className={BOARD_TAB}>
                  Recent births <TabCount n={board.births.length} />
                </TabsTrigger>
              </TabsList>
            </div>
            <TabsContent value="antenatal">
              <ListCard label="Antenatal register" empty={<EmptyState icon={Stethoscope} title="No one in antenatal care">Book a pregnancy to start her antenatal record.</EmptyState>}>
                {board.antenatal.map((a) => <AntenatalRow key={a.pregnancy.id} item={a} />)}
              </ListCard>
            </TabsContent>
            <TabsContent value="labour">
              <ListCard label="Labour ward" empty={<EmptyState icon={HeartPulse} title="No one in labour">Start labour from a woman&apos;s pregnancy page.</EmptyState>}>
                {board.inLabour.map((l) => <LabourRow key={l.labour.id} item={l} />)}
              </ListCard>
            </TabsContent>
            <TabsContent value="births">
              <ListCard label="Recent births" empty={<EmptyState icon={Baby} title="No births in the last six weeks" />}>
                {board.births.map((b) => <BirthRow key={b.labour.id} item={b} />)}
              </ListCard>
            </TabsContent>
          </Tabs>
        </>
      )}
      <BookPregnancyDialog open={booking} onClose={() => setBooking(false)} />
    </>
  );
}

function ListCard({ children, empty, label }: { children: ReactNode[]; empty: ReactNode; label: string }) {
  return (
    <Card className="py-0 shadow-soft ring-border">
      {children.length === 0 ? (
        empty
      ) : (
        <ul className="divide-y" aria-label={label}>
          {children}
        </ul>
      )}
    </Card>
  );
}

function Who({ item }: { item: PregnancySummary }) {
  return (
    <p className="text-sm">
      <Link href={`/maternity/${item.pregnancy.id}`} className="font-semibold text-foreground hover:text-primary">
        {item.name}
      </Link>
      <span className="text-muted-foreground">
        {" "}
        · {item.age} y · {item.obstetricCode}
        {item.mrn && (
          <>
            {" "}
            · <span className="font-mono text-xs">{item.mrn}</span>
          </>
        )}
      </span>
    </p>
  );
}

function AntenatalRow({ item }: { item: PregnancySummary }) {
  const referHint = item.risk.level === "high" && item.atPrimaryCare;
  return (
    <li className="flex flex-col gap-3 px-5 py-4 md:flex-row md:items-center">
      <div className="min-w-0 flex-1 space-y-1">
        <Who item={item} />
        <p className="text-sm text-muted-foreground">
          {item.gestation} · due {formatDate(item.pregnancy.edd)} · {item.visitCount} {item.visitCount === 1 ? "visit" : "visits"}
          {item.risk.factors.length > 0 && <> · {item.risk.factors.slice(0, 2).map((f) => f.label).join("; ")}</>}
        </p>
        {referHint && <p className="text-xs font-medium text-destructive-foreground">High risk at a primary care clinic: refer to the hospital for delivery.</p>}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <RiskBadge level={item.risk.level} score={item.risk.score} />
        {item.nextVisitDate && (
          <StatusBadge tone={item.missedVisit ? "danger" : "neutral"}>
            <CalendarClock aria-hidden className="size-3.5" />
            {item.missedVisit ? `Missed visit (${formatDate(item.nextVisitDate)})` : `Next visit ${formatDate(item.nextVisitDate)}`}
          </StatusBadge>
        )}
        <Button variant="outline" size="sm" asChild>
          <Link href={`/maternity/${item.pregnancy.id}`}>Open</Link>
        </Button>
      </div>
    </li>
  );
}

function LabourRow({ item }: { item: LabourSummary }) {
  const worst = item.warnings.find((w) => w.level === "danger") ?? item.warnings[0];
  return (
    <li className="flex flex-col gap-3 px-5 py-4 md:flex-row md:items-center">
      <div className="min-w-0 flex-1 space-y-1">
        <Who item={item.summary} />
        <p className="text-sm text-muted-foreground">
          {item.summary.gestation} · admitted {formatDateTime(item.labour.admittedAt)} ({item.hoursInLabour} h ago) · cervix {item.latestDilatationCm ?? "?"} cm · {item.labour.entries.length} checks
        </p>
        {worst && <p className={worst.level === "danger" ? "text-sm font-medium text-destructive-foreground" : "text-sm font-medium text-warning-foreground"}>{worst.message}</p>}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {worst ? <StatusBadge tone={worst.level === "danger" ? "danger" : "warn"}>Needs review</StatusBadge> : <StatusBadge tone="ok">Progressing well</StatusBadge>}
        <Button size="sm" asChild>
          <Link href={`/maternity/${item.labour.pregnancyId}`}>Partograph</Link>
        </Button>
      </div>
    </li>
  );
}

function BirthRow({ item }: { item: BirthSummary }) {
  const d = item.labour.delivery!;
  return (
    <li className="flex flex-col gap-3 px-5 py-4 md:flex-row md:items-center">
      <div className="min-w-0 flex-1 space-y-1">
        <Who item={item.summary} />
        <p className="text-sm text-muted-foreground">
          {formatDateTime(d.at)} · {DELIVERY_MODE_LABEL[d.mode]} · blood loss {d.bloodLossMl} mL
        </p>
        <p className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
          {item.babies.map((b, i) =>
            b.patientId ? (
              <Link key={i} href={`/patients/${b.patientId}`} className="font-medium text-primary hover:underline">
                {b.label}, {(b.weightGrams / 1000).toFixed(1)} kg, Apgar {b.apgar5}
              </Link>
            ) : (
              <span key={i} className="text-muted-foreground">
                {b.label}, {b.outcome === "stillbirth" ? "stillbirth" : `${(b.weightGrams / 1000).toFixed(1)} kg`}
              </span>
            ),
          )}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {item.babies.some((b) => b.weightGrams < 2500 && b.outcome === "live-birth") && <StatusBadge tone="warn">Low birth weight</StatusBadge>}
        <Button variant="outline" size="sm" asChild>
          <Link href={`/maternity/${item.labour.pregnancyId}`}>Open</Link>
        </Button>
      </div>
    </li>
  );
}

function BoardSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading maternity">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-24 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-11 w-full max-w-md rounded-xl" />
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-20 rounded-xl" />
      ))}
    </div>
  );
}
