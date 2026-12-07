"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarClock, Syringe } from "lucide-react";
import { getFacility, getImmunisationClinic, type ClinicRow } from "@/lib/data";
import { useData, useSession } from "@/lib/hooks/use-data";
import { formatDate } from "@/lib/utils/time";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { PageHeader } from "@/components/molecules/page-header";
import { SearchField } from "@/components/molecules/search-field";
import { BOARD_TAB, TabCount } from "@/components/molecules/tab-count";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const GROUP = { child: "Child", girl: "HPV", pregnancy: "Pregnancy (Td)" } as const;

/**
 * The immunisation clinic's list: children, girls due for HPV and pregnant
 * women with a dose due or overdue (overdue first), and doses coming up in
 * the next 30 days. Open a patient to record a dose.
 */
export function ImmunisationClinic() {
  const { user, session } = useSession();
  const scope = session?.activeFacility ?? "all";
  const { data: rows, error } = useData(() => getImmunisationClinic(scope), [scope]);
  const [search, setSearch] = useState("");
  if (!user) return null;

  const where = scope !== "all" ? getFacility(scope).name : "all your facilities";
  const q = search.trim().toLowerCase();
  const matching = (rows ?? []).filter((r) => !q || r.name.toLowerCase().includes(q) || r.mrn?.toLowerCase().includes(q));
  const pending = matching.filter((r) => r.due.length + r.overdue.length > 0);
  const upcoming = matching.filter((r) => r.due.length + r.overdue.length === 0);

  return (
    <>
      <PageHeader title="Immunisation" description={`Who needs a vaccine at ${where}, on Nigeria's routine immunisation (NPI) schedule.`} />
      {error ? (
        <ErrorState error={error} />
      ) : !rows ? (
        <div className="space-y-3" aria-busy="true" aria-label="Loading the immunisation list">
          <Skeleton className="h-11 w-full max-w-md rounded-xl" />
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-20 rounded-xl" />
          ))}
        </div>
      ) : (
        <Tabs defaultValue="due" className="gap-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="scroll-quiet -m-1 overflow-x-auto overflow-y-hidden p-1">
              <TabsList className="h-11 rounded-xl bg-card p-1 shadow-soft ring-1 ring-border">
                <TabsTrigger value="due" className={BOARD_TAB}>
                  Due or overdue <TabCount n={pending.length} alert={pending.some((r) => r.overdue.length > 0)} />
                </TabsTrigger>
                <TabsTrigger value="soon" className={BOARD_TAB}>
                  Coming up <TabCount n={upcoming.length} />
                </TabsTrigger>
              </TabsList>
            </div>
            <SearchField value={search} onChange={setSearch} label="Search by name or MRN" placeholder="Search by name or MRN" className="sm:w-72" />
          </div>
          <TabsContent value="due">
            <ClinicList rows={pending} empty={q ? "No one matches your search" : "No one is due for a vaccine"} />
          </TabsContent>
          <TabsContent value="soon">
            <ClinicList rows={upcoming} empty={q ? "No one matches your search" : "No doses coming up in the next 30 days"} />
          </TabsContent>
        </Tabs>
      )}
    </>
  );
}

function ClinicList({ rows, empty }: { rows: ClinicRow[]; empty: string }) {
  return (
    <Card className="py-0 shadow-soft ring-border">
      {rows.length === 0 ? (
        <EmptyState icon={Syringe} title={empty} />
      ) : (
        <ul className="divide-y" aria-label="Patients">
          {rows.map((r) => (
            <li key={r.patientId} className="flex flex-col gap-3 px-5 py-4 md:flex-row md:items-center">
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-sm">
                  <Link href={`/patients/${r.patientId}?tab=immunisations`} className="font-semibold text-foreground hover:text-primary">
                    {r.name}
                  </Link>
                  <span className="text-muted-foreground">
                    {" "}
                    · {r.ageLabel}
                    {r.mrn && (
                      <>
                        {" "}
                        · <span className="font-mono text-xs">{r.mrn}</span>
                      </>
                    )}
                  </span>
                </p>
                <p className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
                  {r.overdue.length > 0 && <span className="font-medium text-destructive-foreground">Overdue: {r.overdue.join(", ")}</span>}
                  {r.due.length > 0 && <span className="font-medium text-warning-foreground">Due: {r.due.join(", ")}</span>}
                  {r.nextUpcoming && (
                    <span className="inline-flex items-center gap-1 text-muted-foreground">
                      <CalendarClock aria-hidden className="size-3.5" /> Next: {r.nextUpcoming.label} on {formatDate(r.nextUpcoming.dueDate)}
                    </span>
                  )}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <StatusBadge tone="neutral" dot={false}>
                  {GROUP[r.group]}
                </StatusBadge>
                <Button size="sm" variant="outline" asChild>
                  <Link href={`/patients/${r.patientId}?tab=immunisations`}>Open card</Link>
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
