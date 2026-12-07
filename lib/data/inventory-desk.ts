/**
 * Ready-to-show data for the Inventory page: stock, movements, requisitions,
 * purchase orders and transfers, with names filled in and the actions this
 * role may take. The actions themselves are in inventory.ts and procurement.ts.
 */
import type { FacilityScope, ID, Kobo, PurchaseOrder, Requisition, StockMovement, StockTransfer } from "@/lib/types";
import { findInventoryItem } from "./catalogue";
import { can, roleCan } from "@/lib/permissions";
import { sumKobo } from "@/lib/utils/money";
import { inFacilities, resolveScope } from "./access";
import { availableQuantity, getStockLevels, getStockMovements, itemName, itemUnit, type StockLevel } from "./inventory";
import { getPurchaseOrders, getRequisitions, getTransfers, outstandingQuantity, ownDepartments } from "./procurement";
import { findRecord } from "./records";
import { requireUser } from "./session";
import { staffName } from "./staff";

const person = (id?: ID) => {
  const p = id ? findRecord("practitioners", id) : undefined;
  return p ? staffName(p) : "";
};
const facilityName = (id: ID) => findRecord("facilities", id)?.name ?? "";

/** A request line with its name, unit and what the store has now. */
export interface LineView {
  itemType: "drug" | "item";
  itemId: ID;
  name: string;
  unit: string;
  quantity: number;
  /** Usable stock at the store that would supply it */
  inStock: number;
}

export interface StockRow extends StockLevel {
  /** "Drug", or the supply category, e.g. "consumable" */
  category: string;
  facilityName: string;
}

export interface MovementRow extends StockMovement {
  name: string;
  unit: string;
  batchNumber: string;
  facilityName: string;
  byName: string;
}

export interface RequisitionRow {
  requisition: Requisition;
  departmentName: string;
  facilityName: string;
  requestedByName: string;
  decidedByName: string;
  lines: LineView[];
  /** Every line can be issued from stock now */
  canFill: boolean;
  /** This user may approve or reject it (seniors and heads: own department only) */
  canDecide: boolean;
}

export interface OrderRow {
  order: PurchaseOrder;
  facilityName: string;
  createdByName: string;
  lines: (LineView & { unitCostKobo: Kobo; received: number; outstanding: number })[];
}

export interface TransferRow {
  transfer: StockTransfer;
  fromName: string;
  toName: string;
  /** Seen from the facility in view: we send it, we receive it, or both are in view */
  direction: "outgoing" | "incoming" | "internal";
  requestedByName: string;
  lines: LineView[];
  canFill: boolean;
}

export interface InventoryDesk {
  can: {
    requisition: boolean;
    decideRequisition: boolean;
    issue: boolean;
    adjust: boolean;
    orders: boolean;
    createOrder: boolean;
    sendOrder: boolean;
    receiveOrder: boolean;
    requestTransfer: boolean;
    dispatchTransfer: boolean;
    receiveTransfer: boolean;
  };
  stock: StockRow[];
  movements: MovementRow[];
  requisitions: RequisitionRow[];
  orders: OrderRow[];
  transfers: TransferRow[];
  totals: {
    lowStock: number;
    expiringSoon: number;
    /** Items with expired stock still on the shelf */
    expiredOnShelf: number;
    requisitionsWaiting: number;
    ordersOpenKobo: Kobo;
    ordersOpenCount: number;
    transfersWaiting: number;
  };
}

function linesFor(facilityId: ID, lines: { itemType: "drug" | "item"; itemId: ID; quantity: number }[]): LineView[] {
  return lines.map((l) => ({ itemType: l.itemType, itemId: l.itemId, quantity: l.quantity, name: itemName(l), unit: itemUnit(l), inStock: availableQuantity(facilityId, l.itemId) }));
}

/** Everything on the Inventory page, for the facilities in view. */
export function getInventoryDesk(scope: FacilityScope): InventoryDesk {
  const user = requireUser();
  const allowed = {
    requisition: can(user, "inventory", "create"),
    decideRequisition: can(user, "inventory", "approve"),
    issue: can(user, "inventory", "update"),
    adjust: can(user, "inventory", "update"),
    orders: can(user, "procurement", "view"),
    createOrder: can(user, "procurement", "create"),
    sendOrder: can(user, "procurement", "approve"),
    receiveOrder: can(user, "procurement", "update"),
    requestTransfer: can(user, "inventory", "update"),
    // Transfers are store work, not something a senior level adds
    dispatchTransfer: roleCan(user.role, "inventory", "approve"),
    receiveTransfer: can(user, "inventory", "update"),
  };
  const ids = resolveScope(scope);

  const stock: StockRow[] = getStockLevels({ scope }).map((l) => ({
    ...l,
    category: l.itemType === "drug" ? "drug" : (findInventoryItem(l.itemId)?.category ?? "consumable"),
    facilityName: facilityName(l.facilityId),
  }));

  const movements: MovementRow[] = getStockMovements({ scope, limit: 200 }).map((m) => ({
    ...m,
    name: itemName(m),
    unit: itemUnit(m),
    batchNumber: findRecord("stockBatches", m.batchId)?.batchNumber ?? "",
    facilityName: facilityName(m.facilityId),
    byName: person(m.createdBy),
  }));

  const mine = ownDepartments(user);
  const requisitions: RequisitionRow[] = getRequisitions(scope).map((r) => {
    const lines = linesFor(r.facilityId, r.lines);
    return {
      requisition: r,
      departmentName: findRecord("departments", r.departmentId)?.name ?? "",
      facilityName: facilityName(r.facilityId),
      requestedByName: person(r.requestedBy),
      decidedByName: person(r.decidedBy),
      lines,
      canFill: lines.every((l) => l.inStock >= l.quantity),
      canDecide: roleCan(user.role, "inventory", "approve") || (can(user, "inventory", "approve") && mine.includes(r.departmentId)),
    };
  });

  const orders: OrderRow[] = allowed.orders
    ? getPurchaseOrders(scope).map((o) => ({
        order: o,
        facilityName: facilityName(o.facilityId),
        createdByName: person(o.createdBy),
        lines: o.lines.map((l) => {
          // Seeded "received" orders have no per-line count: treat them as complete
          const received = l.receivedQuantity ?? (o.poStatus === "received" ? l.quantity : 0);
          return {
            ...linesFor(o.facilityId, [l])[0],
            unitCostKobo: l.unitCostKobo,
            received,
            outstanding: o.poStatus === "received" || o.poStatus === "cancelled" ? 0 : outstandingQuantity({ ...l, receivedQuantity: received }),
          };
        }),
      }))
    : [];

  const transfers: TransferRow[] = getTransfers(scope).map((t) => {
    const lines = linesFor(t.facilityId, t.lines);
    const sends = inFacilities(t.facilityId, ids);
    const receives = inFacilities(t.toFacilityId, ids);
    return {
      transfer: t,
      fromName: facilityName(t.facilityId),
      toName: facilityName(t.toFacilityId),
      direction: sends && receives ? "internal" : sends ? "outgoing" : "incoming",
      requestedByName: person(t.createdBy),
      lines,
      canFill: lines.every((l) => l.inStock >= l.quantity),
    };
  });

  const openOrders = orders.filter((o) => o.order.poStatus === "sent" || o.order.poStatus === "partly-received");
  return {
    can: allowed,
    stock,
    movements,
    requisitions,
    orders,
    transfers,
    totals: {
      lowStock: stock.filter((s) => s.lowStock).length,
      expiringSoon: stock.filter((s) => s.expiringSoon).length,
      expiredOnShelf: stock.filter((s) => s.expiredQuantity > 0).length,
      requisitionsWaiting: requisitions.filter((r) => r.requisition.requisitionStatus === "submitted" || r.requisition.requisitionStatus === "approved").length,
      ordersOpenKobo: sumKobo(openOrders.flatMap((o) => o.lines.map((l) => l.outstanding * l.unitCostKobo))),
      ordersOpenCount: openOrders.length,
      // Transfers waiting on someone in view: to dispatch (we send) or to receive (we get)
      transfersWaiting: transfers.filter((t) => (t.transfer.transferStatus === "requested" && t.direction !== "incoming") || (t.transfer.transferStatus === "in-transit" && t.direction !== "outgoing")).length,
    },
  };
}
