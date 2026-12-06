import { Suspense } from "react";
import { InventoryDesk, InventorySkeleton } from "@/components/organisms/inventory/inventory-desk";
import { RequirePermission } from "@/components/templates/require-permission";

/**
 * Inventory and procurement: stock, requisitions, purchase orders, transfers
 * and the stock ledger. `?tab=orders` opens a tab directly (used by quick actions).
 */
export default function InventoryPage({ searchParams }: PageProps<"/inventory">) {
  return (
    <Suspense fallback={<InventorySkeleton />}>
      {searchParams.then(({ tab }) => (
        <RequirePermission resource="inventory">
          <InventoryDesk initialTab={typeof tab === "string" ? tab : undefined} />
        </RequirePermission>
      ))}
    </Suspense>
  );
}
