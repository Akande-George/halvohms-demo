"use client";

import Link from "next/link";
import { ArrowRight, BedDouble, ClipboardList } from "lucide-react";
import { getWardRoundList } from "@/lib/data";
import { useData, useSession } from "@/lib/hooks/use-data";
import { formatDate, lagosDate } from "@/lib/utils/time";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { PageHeader } from "@/components/molecules/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/** Every ward in view with how far today's round has got. */
export function RoundPicker() {
  const { session } = useSession();
  const scope = session?.activeFacility ?? "all";
  const { data, error } = useData(() => getWardRoundList(scope), [scope]);

  const header = <PageHeader title="Ward rounds" description={`Today, ${formatDate(lagosDate())}. Pick a ward to go bed by bed: early warning score, trends, medicines, results, nursing notes and yesterday's plan.`} />;
  if (error) return <ErrorState error={error} />;
  if (!data) {
    return (
      <>
        {header}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label="Loading wards">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-40 rounded-xl" />
          ))}
        </div>
      </>
    );
  }
  return (
    <>
      {header}
      {data.length === 0 ? (
        <Card className="shadow-soft ring-border">
          <EmptyState icon={BedDouble} title="No wards here">
            Wards are set up on the Facilities page.
          </EmptyState>
        </Card>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {data.map((w) => {
            const done = w.patients > 0 && w.seen === w.patients;
            return (
              <li key={w.ward.id}>
                <Card className="shadow-soft h-full gap-3 p-5 ring-border">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="font-semibold">{w.ward.name}</h2>
                      <p className="text-sm text-muted-foreground">
                        {w.departmentName}
                        {scope === "all" && ` · ${w.facilityName}`}
                      </p>
                    </div>
                    {done ? <StatusBadge tone="ok">Round done</StatusBadge> : w.seen > 0 ? <StatusBadge tone="info">In progress</StatusBadge> : null}
                  </div>
                  <dl className="grid grid-cols-3 gap-2 text-sm">
                    <div>
                      <dt className="text-muted-foreground">Patients</dt>
                      <dd className="text-lg font-semibold tabular-nums">{w.patients}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Seen today</dt>
                      <dd className="text-lg font-semibold tabular-nums">{w.seen}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">NEWS2 5+</dt>
                      <dd className={w.highRisk ? "text-lg font-semibold text-destructive-foreground tabular-nums" : "text-lg font-semibold tabular-nums"}>{w.highRisk}</dd>
                    </div>
                  </dl>
                  <Button asChild variant={w.patients ? "default" : "outline"} className="mt-auto" disabled={!w.patients}>
                    {w.patients ? (
                      <Link href={`/wards/round/${w.ward.id}`}>
                        <ClipboardList aria-hidden /> {w.seen ? "Continue round" : "Start round"} <ArrowRight aria-hidden />
                      </Link>
                    ) : (
                      <span>No patients</span>
                    )}
                  </Button>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
