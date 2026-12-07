"use client";

import { useState } from "react";
import Link from "next/link";
import { Baby, Plus } from "lucide-react";
import { getPatientPregnancies, type PatientChart } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import { formatDate } from "@/lib/utils/time";
import { RiskBadge } from "@/components/atoms/risk-badge";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { BookPregnancyDialog } from "@/components/organisms/maternity/book-pregnancy-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

const STATUS = { active: "In antenatal care", "in-labour": "In labour", delivered: "Delivered", ended: "Closed" } as const;

/** Her pregnancies, each linking to its antenatal and labour record. */
export function PregnancyTab({ chart, canBook }: { chart: PatientChart; canBook: boolean }) {
  const { data: pregnancies, error } = useData(() => getPatientPregnancies(chart.patient.id), [chart.patient.id]);
  const [booking, setBooking] = useState(false);
  if (error) return <ErrorState error={error} />;
  if (!pregnancies) return <Skeleton className="h-40 rounded-xl" aria-label="Loading pregnancies" />;
  const open = pregnancies.some((p) => p.pregnancy.episodeStatus === "active" || p.pregnancy.episodeStatus === "in-labour");
  const name = `${chart.patient.name.given} ${chart.patient.name.family}`;

  return (
    <>
      {canBook && !open && (
        <div className="mb-4">
          <Button variant="outline" onClick={() => setBooking(true)}>
            <Plus aria-hidden /> Book a pregnancy
          </Button>
        </div>
      )}
      {pregnancies.length === 0 ? (
        <Card className="shadow-soft ring-border">
          <EmptyState icon={Baby} title="No pregnancies on record">
            Booked pregnancies, antenatal visits and births appear here.
          </EmptyState>
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {pregnancies.map((s) => (
            <Card key={s.pregnancy.id} className="shadow-soft gap-3 p-4 ring-border">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge tone={s.pregnancy.episodeStatus === "delivered" ? "ok" : s.pregnancy.episodeStatus === "ended" ? "neutral" : "brand"}>{STATUS[s.pregnancy.episodeStatus]}</StatusBadge>
                <RiskBadge level={s.risk.level} score={s.risk.score} />
              </div>
              <p className="text-sm">
                {s.obstetricCode} · {s.gestation} · due {formatDate(s.pregnancy.edd)}
              </p>
              <p className="text-xs text-muted-foreground">
                Booked {formatDate(s.pregnancy.bookedAt)} at {s.facilityName} · {s.visitCount} antenatal {s.visitCount === 1 ? "visit" : "visits"}
              </p>
              <Button variant="outline" size="sm" className="self-start" asChild>
                <Link href={`/maternity/${s.pregnancy.id}`}>Open pregnancy record</Link>
              </Button>
            </Card>
          ))}
        </div>
      )}
      <BookPregnancyDialog open={booking} onClose={() => setBooking(false)} patient={{ id: chart.patient.id, name }} />
    </>
  );
}
