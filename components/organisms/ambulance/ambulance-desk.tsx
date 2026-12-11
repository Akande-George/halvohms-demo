"use client";

import { useState } from "react";
import { Ambulance, PhoneCall } from "lucide-react";
import { getAmbulanceTrip, getDispatchBoard, getMyTrip, type TripRow } from "@/lib/data";
import { can } from "@/lib/permissions";
import { useData, useSession } from "@/lib/hooks/use-data";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { PageHeader } from "@/components/molecules/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DispatchDialog } from "./dispatch-dialog";
import { FleetList } from "./fleet-list";
import { LogCallDialog } from "./log-call-dialog";
import { TripCard } from "./trip-card";
import { TripDialog } from "./trip-dialog";

function TripList({ rows, empty, onOpen }: { rows?: TripRow[]; empty: string; onOpen: (id: string) => void }) {
  if (!rows) return <Skeleton className="h-32" />;
  if (rows.length === 0)
    return (
      <Card>
        <EmptyState icon={Ambulance} title={empty} />
      </Card>
    );
  return (
    <ul className="grid gap-3 lg:grid-cols-2">
      {rows.map((r) => (
        <li key={r.trip.id}>
          <TripCard row={r} onOpen={() => onOpen(r.trip.id)} />
        </li>
      ))}
    </ul>
  );
}

/**
 * The ambulance page. Dispatchers get the live board, the fleet and today's
 * finished trips. Crew see their own trip first, then the live board.
 */
export function AmbulanceDesk() {
  const { user, session } = useSession();
  const scope = session?.activeFacility ?? "all";
  const [openId, setOpenId] = useState<string | null>(null);
  const [dispatching, setDispatching] = useState<TripRow | null>(null);
  const [logging, setLogging] = useState(false);
  const { data: board, error } = useData(() => getDispatchBoard(scope), [scope]);
  const { data: mine } = useData(() => getMyTrip(), []);
  // Read the open trip again on every change so its window stays current
  const { data: open } = useData(() => (openId ? getAmbulanceTrip(openId) : null), [openId]);
  if (!user) return null;
  const dispatcher = can(user.role, "ambulance", "create");
  const isCrew = !dispatcher && can(user.role, "ambulance", "update");

  return (
    <>
      <PageHeader
        title="Ambulance"
        description={dispatcher ? "Emergency calls, ambulances on the road, and the fleet." : "Your trip, and every ambulance call on the road now."}
        actions={
          dispatcher && scope !== "all" ? (
            <Button onClick={() => setLogging(true)}>
              <PhoneCall aria-hidden /> Log a call
            </Button>
          ) : undefined
        }
      />
      {error && <ErrorState error={error} />}

      {isCrew && (
        <section aria-labelledby="my-trip" className="mb-6 space-y-2">
          <h2 id="my-trip" className="text-base font-semibold">
            Your trip
          </h2>
          {mine ? (
            <TripCard row={mine} onOpen={() => setOpenId(mine.trip.id)} />
          ) : (
            <Card>
              <EmptyState icon={Ambulance} title="You are not on a call">
                When the dispatcher sends you, the trip appears here.
              </EmptyState>
            </Card>
          )}
        </section>
      )}

      <Tabs defaultValue="live" className="gap-4">
        <TabsList>
          <TabsTrigger value="live">Live calls{board ? ` (${board.live.length})` : ""}</TabsTrigger>
          <TabsTrigger value="fleet">Fleet</TabsTrigger>
          <TabsTrigger value="finished">Finished today</TabsTrigger>
        </TabsList>
        <TabsContent value="live">
          <TripList rows={board?.live} empty="No calls right now" onOpen={setOpenId} />
        </TabsContent>
        <TabsContent value="fleet">{board ? <FleetList fleet={board.fleet} canManage={dispatcher} /> : <Skeleton className="h-32" />}</TabsContent>
        <TabsContent value="finished">
          <TripList rows={board?.finished} empty="No finished trips today" onOpen={setOpenId} />
        </TabsContent>
      </Tabs>

      <TripDialog row={open ?? null} onDispatch={(r) => {
          setOpenId(null);
          setDispatching(r);
        }} onClose={() => setOpenId(null)} />
      <DispatchDialog row={dispatching} onClose={() => setDispatching(null)} />
      {scope !== "all" && <LogCallDialog open={logging} facilityId={scope} onClose={() => setLogging(false)} />}
    </>
  );
}
