"use client";

import { useState } from "react";
import { AlertTriangle, CalendarClock, ClipboardList, Truck } from "lucide-react";
import { getFacility, getInventoryDesk } from "@/lib/data";
import { useData, useSession } from "@/lib/hooks/use-data";
import { formatNairaWhole } from "@/lib/utils/money";
import { ErrorState } from "@/components/molecules/error-state";
import { PageHeader } from "@/components/molecules/page-header";
import { StatTile } from "@/components/molecules/stat-tile";
import { BOARD_TAB, TabCount } from "@/components/molecules/tab-count";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ItemCataloguePanel } from "./item-catalogue-panel";
import { MovementsPanel } from "./movements-panel";
import { OrdersPanel } from "./orders-panel";
import { RequisitionsPanel } from "./requisitions-panel";
import { StockPanel } from "./stock-panel";
import { TransfersPanel } from "./transfers-panel";

/**
 * The Inventory page. The store sees everything; wards and departments see
 * stock and their requisitions. Each tab only shows if the role may use it.
 */
export function InventoryDesk({ initialTab }: { initialTab?: string }) {
  const { session, user } = useSession();
  const scope = session?.activeFacility ?? "all";
  const { data, error } = useData(() => getInventoryDesk(scope), [scope]);
  const [actionError, setActionError] = useState<Error | null>(null);

  if (error) return <ErrorState error={error} />;
  if (!data) {
    return (
      <>
        <PageHeader title="Inventory and procurement" description="Stock, requisitions, purchase orders and transfers." />
        <InventorySkeleton />
      </>
    );
  }

  const { can, totals } = data;
  const isStore = can.issue;
  const where = scope !== "all" ? getFacility(scope).name : "all your facilities";
  const tabs = [
    // Wards start on their requisitions; the store on its stock
    !isStore && "requisitions",
    "stock",
    isStore && "requisitions",
    can.orders && "orders",
    (can.requestTransfer || can.dispatchTransfer) && "transfers",
    isStore && "movements",
    isStore && "items",
  ].filter(Boolean) as string[];
  // Wards: their own requests still with the store
  const mine = data.requisitions.filter((r) => r.requisition.requestedBy === user?.id && (r.requisition.requisitionStatus === "submitted" || r.requisition.requisitionStatus === "approved")).length;
  const start = initialTab && tabs.includes(initialTab) ? initialTab : tabs[0];

  return (
    <>
      <PageHeader
        title="Inventory and procurement"
        description={isStore ? `Stock by batch and expiry, requests from wards, orders to suppliers and transfers at ${where}.` : `Stock at ${where}, and your requests to the store.`}
      />
      <div className="space-y-5">
        {actionError && <ErrorState error={actionError} />}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatTile icon={AlertTriangle} tone="danger" label="Low or out of stock" value={String(totals.lowStock)} hint="At or below reorder level" />
          <StatTile icon={CalendarClock} tone="warn" label="Expiring within 90 days" value={String(totals.expiringSoon)} hint={totals.expiredOnShelf ? `${totals.expiredOnShelf} with expired stock on the shelf` : "No expired stock on the shelf"} index={1} />
          <StatTile icon={ClipboardList} tone="brand" label="Requisitions open" value={String(totals.requisitionsWaiting)} hint={isStore ? "To approve or issue" : "Waiting at the store"} index={2} />
          {can.orders ? (
            <StatTile icon={Truck} tone="info" label="On order" value={formatNairaWhole(totals.ordersOpenKobo)} hint={`${totals.ordersOpenCount} order${totals.ordersOpenCount === 1 ? "" : "s"} with the supplier`} index={3} />
          ) : isStore ? (
            <StatTile icon={Truck} tone="info" label="Transfers to act on" value={String(totals.transfersWaiting)} hint="Between facilities" index={3} />
          ) : (
            <StatTile icon={Truck} tone="info" label="Your requests" value={String(mine)} hint="Not yet issued to you" index={3} />
          )}
        </div>

        <Tabs defaultValue={start} className="gap-4" onValueChange={() => setActionError(null)}>
          <div className="scroll-quiet -m-1 overflow-x-auto overflow-y-hidden p-1">
            <TabsList className="h-11 rounded-xl bg-card p-1 shadow-soft ring-1 ring-border">
              {tabs.map((t) => (
                <TabsTrigger key={t} value={t} className={BOARD_TAB}>
                  {t === "stock" && (
                    <>
                      Stock <TabCount n={data.stock.length} />
                    </>
                  )}
                  {t === "requisitions" && <>Requisitions {totals.requisitionsWaiting > 0 && <TabCount n={totals.requisitionsWaiting} />}</>}
                  {t === "orders" && <>Purchase orders {totals.ordersOpenCount > 0 && <TabCount n={totals.ordersOpenCount} />}</>}
                  {t === "transfers" && <>Transfers {totals.transfersWaiting > 0 && <TabCount n={totals.transfersWaiting} />}</>}
                  {t === "movements" && "Stock movements"}
                  {t === "items" && "Item catalogue"}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>

          <TabsContent value="stock">
            <StockPanel rows={data.stock} canAdjust={can.adjust} showFacility={scope === "all"} onError={setActionError} />
          </TabsContent>
          <TabsContent value="requisitions">
            <RequisitionsPanel rows={data.requisitions} can={can} scope={scope} onError={setActionError} />
          </TabsContent>
          {tabs.includes("orders") && (
            <TabsContent value="orders">
              <OrdersPanel rows={data.orders} can={can} scope={scope} onError={setActionError} />
            </TabsContent>
          )}
          {tabs.includes("transfers") && (
            <TabsContent value="transfers">
              <TransfersPanel rows={data.transfers} can={can} scope={scope} onError={setActionError} />
            </TabsContent>
          )}
          {tabs.includes("items") && (
            <TabsContent value="items">
              <ItemCataloguePanel />
            </TabsContent>
          )}
          {tabs.includes("movements") && (
            <TabsContent value="movements">
              <MovementsPanel rows={data.movements} showFacility={scope === "all"} />
            </TabsContent>
          )}
        </Tabs>
      </div>
    </>
  );
}

export function InventorySkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading inventory">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[104px] rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-11 w-[36rem] max-w-full rounded-xl" />
      <Skeleton className="h-96 rounded-2xl" />
    </div>
  );
}
