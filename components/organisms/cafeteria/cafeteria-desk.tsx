"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { UtensilsCrossed } from "lucide-react";
import { getCafeteriaDesk, getCafeteriaFacilities } from "@/lib/data";
import { useData, useSession } from "@/lib/hooks/use-data";
import { can } from "@/lib/permissions";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { PageHeader } from "@/components/molecules/page-header";
import { BOARD_TAB } from "@/components/molecules/tab-count";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MenuPanel } from "./menu-panel";
import { SalesPanel } from "./sales-panel";
import { TillPanel } from "./till-panel";
import { WardMealsPanel } from "./ward-meals-panel";

/** The cafeteria page: menu for everyone, till and sales for the catering team, ward meals for the kitchen and nurses. */
export function CafeteriaDesk() {
  const { session, user } = useSession();
  const scope = session?.activeFacility ?? "all";
  const tab = useSearchParams().get("tab") ?? "menu";
  const { data: places, error: placesError } = useData(() => getCafeteriaFacilities(scope), [scope]);
  // On "All facilities" the group admin picks which cafeteria to look at
  const [picked, setPicked] = useState("");
  const facilityId = scope !== "all" ? scope : picked || places?.[0]?.id || "";
  const hasCafeteria = !!places?.some((p) => p.id === facilityId);
  const { data: desk, error } = useData(() => (facilityId && hasCafeteria ? getCafeteriaDesk(facilityId) : null), [facilityId, hasCafeteria]);
  const seeMeals = !!user && can(user, "diet", "view");

  const header = (
    <PageHeader
      title="Cafeteria"
      description="Today's menu in naira, the till for staff and visitors, and meals for the wards by diet."
      actions={
        scope === "all" && places && places.length > 1 ? (
          <div className="w-64">
            <ChoiceSelect id="caf-facility" value={facilityId} onChange={setPicked} options={places.map((p) => ({ value: p.id, label: p.name }))} />
          </div>
        ) : undefined
      }
    />
  );

  if (placesError || error) return <ErrorState error={(placesError ?? error)!} />;
  if (!places) return <CafeteriaSkeleton header={header} />;
  if (!hasCafeteria) {
    return (
      <>
        {header}
        <Card className="shadow-soft ring-border">
          <EmptyState icon={UtensilsCrossed} title="No cafeteria here">
            This facility does not run a cafeteria. Staff and patients are fed from the main hospital.
          </EmptyState>
        </Card>
      </>
    );
  }
  if (!desk) return <CafeteriaSkeleton header={header} />;

  return (
    <>
      {header}
      <Tabs defaultValue={tab} className="gap-4">
        <TabsList className="h-auto flex-wrap justify-start rounded-xl bg-card p-1 shadow-soft ring-1 ring-border">
          <TabsTrigger value="menu" className={BOARD_TAB}>
            Menu
          </TabsTrigger>
          {desk.can.sell && (
            <TabsTrigger value="till" className={BOARD_TAB}>
              Till
            </TabsTrigger>
          )}
          {desk.can.sell && (
            <TabsTrigger value="sales" className={BOARD_TAB}>
              Today&apos;s sales ({desk.totals.count})
            </TabsTrigger>
          )}
          {seeMeals && (
            <TabsTrigger value="meals" className={BOARD_TAB}>
              Ward meals
            </TabsTrigger>
          )}
        </TabsList>
        <TabsContent value="menu">
          <MenuPanel desk={desk} />
        </TabsContent>
        {desk.can.sell && (
          <TabsContent value="till">
            <TillPanel desk={desk} />
          </TabsContent>
        )}
        {desk.can.sell && (
          <TabsContent value="sales">
            <SalesPanel desk={desk} />
          </TabsContent>
        )}
        {seeMeals && (
          <TabsContent value="meals">
            <WardMealsPanel facilityId={desk.facility.id} />
          </TabsContent>
        )}
      </Tabs>
    </>
  );
}

function CafeteriaSkeleton({ header }: { header: React.ReactNode }) {
  return (
    <>
      {header}
      <div className="space-y-4" aria-busy="true" aria-label="Loading the cafeteria">
        <Skeleton className="h-11 w-80 rounded-xl" />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-32 rounded-xl" />
          ))}
        </div>
      </div>
    </>
  );
}
