"use client";

import { useState } from "react";
import { HandHelping, Pill } from "lucide-react";
import { getDispensedToday, getFacility, getMyFacilities, getPharmacyQueue, getPharmacyStock, groupQueueByPatient, type PharmacyPatientGroup, type PharmacyQueueItem } from "@/lib/data";
import { useData, useSession } from "@/lib/hooks/use-data";
import { can } from "@/lib/permissions";
import { formatTime } from "@/lib/utils/time";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { PageHeader } from "@/components/molecules/page-header";
import { BOARD_TAB, TabCount } from "@/components/molecules/tab-count";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PatientDispenseDialog, type DispenseTarget } from "./patient-dispense-dialog";
import { PatientQueueCard } from "./patient-queue-card";
import { QueryDialog } from "./query-dialog";
import { DrugCataloguePanel } from "./drug-catalogue-panel";
import { FormularyPanel } from "./formulary-panel";
import { StockTable } from "./stock-table";


/**
 * The pharmacy: prescriptions waiting, drug stock by batch and expiry,
 * and what was handed over today.
 */
export function PharmacyBoard() {
  const { user, session } = useSession();
  const scope = session?.activeFacility ?? "all";
  const { data, error } = useData(
    () => ({ queue: getPharmacyQueue(scope), stock: getPharmacyStock({ scope }), today: getDispensedToday(scope) }),
    [scope],
  );
  const [dispensing, setDispensing] = useState<DispenseTarget | null>(null);
  const [query, setQuery] = useState<{ item: PharmacyQueueItem; mode: "hold" | "resume" } | null>(null);
  const [actionError, setActionError] = useState<Error | null>(null);
  if (!user) return null;

  const canDispense = can(user, "dispensing", "create");
  const canQuery = can(user, "prescriptions", "update") && canDispense;
  const canWriteOff = can(user, "pharmacy-stock", "update");
  const where = scope !== "all" ? getFacility(scope).name : "all your facilities";
  const facilityNames = Object.fromEntries(getMyFacilities().map((f) => [f.id, f.name]));

  function actionsFor(group: PharmacyPatientGroup, item: PharmacyQueueItem) {
    if (item.request.requestStatus === "on-hold") {
      return canQuery && <Button size="sm" variant="outline" onClick={() => setQuery({ item, mode: "resume" })}>Query answered</Button>;
    }
    return (
      <>
        {canDispense && (
          <Button size="sm" disabled={item.inStock === 0} onClick={() => setDispensing({ group, only: [item.request.id] })}>
            {item.inStock < item.remaining && item.inStock > 0 ? "Part dispense" : "Dispense"}
          </Button>
        )}
        {canQuery && (
          <Button size="sm" variant="outline" onClick={() => setQuery({ item, mode: "hold" })}>
            Query prescriber
          </Button>
        )}
      </>
    );
  }

  const low = data?.stock.filter((l) => l.lowStock).length ?? 0;
  const expired = data?.stock.filter((l) => l.expiredQuantity > 0).length ?? 0;

  return (
    <>
      <PageHeader
        title="Pharmacy"
        description={`Prescriptions and drug stock at ${where}. Stock always leaves from the batch that expires first.`}
        actions={
          data && (
            <div className="flex flex-wrap gap-2">
              {low > 0 && <StatusBadge tone="danger">{low} drugs low on stock</StatusBadge>}
              {expired > 0 && <StatusBadge tone="warn">{expired} with expired batches</StatusBadge>}
            </div>
          )
        }
      />
      {actionError && (
        <div className="mb-4">
          <ErrorState error={actionError} />
        </div>
      )}

      {error ? (
        <ErrorState error={error} />
      ) : !data ? (
        <PharmacySkeleton />
      ) : (
        <Tabs defaultValue="queue" className="gap-4">
          <div className="scroll-quiet -m-1 overflow-x-auto overflow-y-hidden p-1">
            <TabsList className="h-11 rounded-xl bg-card p-1 shadow-soft ring-1 ring-border">
              <TabsTrigger value="queue" className={BOARD_TAB}>
                Prescriptions <TabCount n={data.queue.length} />
              </TabsTrigger>
              <TabsTrigger value="stock" className={BOARD_TAB}>
                Stock <TabCount n={low} alert={low > 0} />
              </TabsTrigger>
              <TabsTrigger value="today" className={BOARD_TAB}>
                Dispensed today <TabCount n={data.today.length} />
              </TabsTrigger>
              <TabsTrigger value="formulary" className={BOARD_TAB}>
                Formulary
              </TabsTrigger>
              <TabsTrigger value="catalogue" className={BOARD_TAB}>
                Drug catalogue
              </TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="queue">
            <Card className="py-0 shadow-soft ring-border">
              {data.queue.length === 0 ? (
                <EmptyState icon={Pill} title="No prescriptions waiting" />
              ) : (
                // One card per patient, their medicines underneath
                <ul className="divide-y overflow-hidden rounded-xl" aria-label="Patients waiting for medicines">
                  {groupQueueByPatient(data.queue).map((group) => (
                    <PatientQueueCard
                      key={group.key}
                      group={group}
                      onDispenseAll={canDispense ? () => setDispensing({ group }) : undefined}
                      lineActions={(item) => actionsFor(group, item)}
                    />
                  ))}
                </ul>
              )}
            </Card>
          </TabsContent>

          <TabsContent value="stock">
            <StockTable levels={data.stock} canWriteOff={canWriteOff} showFacility={scope === "all"} facilityNames={facilityNames} onError={setActionError} />
          </TabsContent>

          <TabsContent value="catalogue">
            <DrugCataloguePanel />
          </TabsContent>

          <TabsContent value="formulary">
            <FormularyPanel scope={scope} />
          </TabsContent>

          <TabsContent value="today">
            <Card className="py-0 shadow-soft ring-border">
              {data.today.length === 0 ? (
                <EmptyState icon={HandHelping} title="Nothing handed over yet today" />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/60 hover:bg-muted/60">
                      <TableHead className="pl-5">Time</TableHead>
                      <TableHead>Patient</TableHead>
                      <TableHead>Medicine</TableHead>
                      <TableHead className="text-right">Quantity</TableHead>
                      <TableHead className="hidden md:table-cell">Batch</TableHead>
                      <TableHead className="hidden pr-5 lg:table-cell">Pharmacist</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.today.map((d) => (
                      <TableRow key={d.dispense.id}>
                        <TableCell className="pl-5 font-mono tabular-nums">{formatTime(d.dispense.handedOverAt)}</TableCell>
                        <TableCell>{d.patientName}</TableCell>
                        <TableCell>{d.drugName}</TableCell>
                        <TableCell className="text-right font-mono tabular-nums">{d.dispense.quantity}</TableCell>
                        <TableCell className="hidden font-mono md:table-cell">{d.batchNumber}</TableCell>
                        <TableCell className="hidden pr-5 lg:table-cell">{d.pharmacist}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </Card>
          </TabsContent>
        </Tabs>
      )}

      <PatientDispenseDialog target={dispensing} onClose={() => setDispensing(null)} />
      <QueryDialog item={query?.item ?? null} mode={query?.mode ?? "hold"} onClose={() => setQuery(null)} />
    </>
  );
}

export function PharmacySkeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading pharmacy">
      <Skeleton className="h-11 w-full max-w-md rounded-xl" />
      {[0, 1, 2, 3].map((i) => (
        <Skeleton key={i} className="h-28 rounded-xl" />
      ))}
    </div>
  );
}
