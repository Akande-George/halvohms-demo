/**
 * Inventory and procurement: stock by batch, movements, requisitions,
 * purchase orders and transfers between facilities.
 *
 * Stock always leaves from the batch that expires first ("first expiry, first out").
 */
import type {
  FacilityScope,
  ID,
  ISODate,
  PurchaseOrder,
  RequestLine,
  Requisition,
  StockBatch,
  StockMovement,
  StockMovementType,
  StockTransfer,
} from "@/lib/types";
import { DRUGS, findDrug } from "@/lib/codes/atc";
import { findInventoryItem, INVENTORY_ITEMS } from "@/lib/codes/inventory-items";
import { pad } from "@/lib/utils/ids";
import { sumKobo } from "@/lib/utils/money";
import { addDaysIso, daysUntil, lagosDate, nowIso } from "@/lib/utils/time";
import { assertCan, inFacilities, requireFacility, resolveScope } from "./access";
import { logAudit } from "./audit";
import { NotFoundError, RuleError } from "./errors";
import { activeOnly, findRecord, insertRecord, listRecords, updateRecord } from "./records";

// ─── Reading stock ──────────────────────────────────────────────────────

/** Batches that can still be used: in stock and not expired. Earliest expiry first. */
export function usableBatches(facilityId: ID, itemId: ID): StockBatch[] {
  const today = lagosDate();
  return activeOnly(listRecords("stockBatches"))
    .filter((b) => b.facilityId === facilityId && b.itemId === itemId && b.quantity > 0)
    .filter((b) => !b.expiryDate || b.expiryDate > today)
    .sort((a, b) => (a.expiryDate ?? "9999").localeCompare(b.expiryDate ?? "9999"));
}

export function availableQuantity(facilityId: ID, itemId: ID): number {
  return usableBatches(facilityId, itemId).reduce((total, b) => total + b.quantity, 0);
}

export interface StockLevel {
  facilityId: ID;
  itemType: "drug" | "item";
  itemId: ID;
  name: string;
  unit: string;
  /** Usable (unexpired) quantity */
  quantity: number;
  reorderLevel: number;
  lowStock: boolean;
  nearestExpiry?: ISODate;
  /** Some usable stock expires within 90 days */
  expiringSoon: boolean;
  /** Quantity sitting in expired batches that should be removed */
  expiredQuantity: number;
  batches: StockBatch[];
}

/** Reorder levels in the catalogue are for the main hospital; smaller sites keep less. */
function reorderLevelAt(facilityId: ID, base: number, itemType: "drug" | "item"): number {
  const scale = facilityId === "fac-ilr" ? 1 : facilityId === "fac-lag" ? 0.7 : 0.3;
  return Math.max(itemType === "drug" ? 5 : 2, Math.round(base * scale));
}

export function getStockLevels(filter: { scope?: FacilityScope; itemType?: "drug" | "item"; lowOnly?: boolean } = {}): StockLevel[] {
  const ids = resolveScope(filter.scope);
  const today = lagosDate();
  const batches = activeOnly(listRecords("stockBatches")).filter((b) => ids.includes(b.facilityId));
  const levels: StockLevel[] = [];
  for (const facilityId of ids) {
    const here = batches.filter((b) => b.facilityId === facilityId);
    const catalogue = [
      ...DRUGS.map((d) => ({ itemType: "drug" as const, itemId: d.id, name: `${d.genericName} ${d.strength}`, unit: d.unit, reorder: d.reorderLevel })),
      ...INVENTORY_ITEMS.map((i) => ({ itemType: "item" as const, itemId: i.id, name: i.name, unit: i.unit, reorder: i.reorderLevel })),
    ].filter((c) => !filter.itemType || c.itemType === filter.itemType);
    for (const item of catalogue) {
      const itemBatches = here.filter((b) => b.itemId === item.itemId);
      if (itemBatches.length === 0) continue; // not stocked at this facility
      const usable = itemBatches.filter((b) => b.quantity > 0 && (!b.expiryDate || b.expiryDate > today));
      const quantity = usable.reduce((t, b) => t + b.quantity, 0);
      const nearestExpiry = usable.map((b) => b.expiryDate).filter(Boolean).sort()[0];
      const reorderLevel = reorderLevelAt(facilityId, item.reorder, item.itemType);
      levels.push({
        facilityId,
        itemType: item.itemType,
        itemId: item.itemId,
        name: item.name,
        unit: item.unit,
        quantity,
        reorderLevel,
        lowStock: quantity <= reorderLevel,
        nearestExpiry,
        expiringSoon: nearestExpiry ? daysUntil(nearestExpiry) <= 90 : false,
        expiredQuantity: itemBatches.filter((b) => b.expiryDate && b.expiryDate <= today).reduce((t, b) => t + b.quantity, 0),
        batches: itemBatches.sort((a, b) => (a.expiryDate ?? "9999").localeCompare(b.expiryDate ?? "9999")),
      });
    }
  }
  return levels.filter((l) => !filter.lowOnly || l.lowStock).sort((a, b) => a.name.localeCompare(b.name));
}

export function getStockMovements(filter: { scope?: FacilityScope; itemId?: ID; limit?: number } = {}): StockMovement[] {
  assertCan("inventory", "view");
  const ids = resolveScope(filter.scope);
  return activeOnly(listRecords("stockMovements"))
    .filter((m) => inFacilities(m.facilityId, ids))
    .filter((m) => !filter.itemId || m.itemId === filter.itemId)
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, filter.limit ?? 300);
}

// ─── Moving stock ───────────────────────────────────────────────────────

/**
 * Take stock out, batch by batch, earliest expiry first. Records a movement
 * per batch. Throws if there is not enough. Returns what was taken from where.
 * No permission check: the calling action (dispense, issue, transfer) is checked.
 */
export function takeStock(
  facilityId: ID,
  itemType: "drug" | "item",
  itemId: ID,
  quantity: number,
  movementType: StockMovementType,
  reference: string,
  actorId: ID,
): { batch: StockBatch; quantity: number }[] {
  const batches = usableBatches(facilityId, itemId);
  const available = batches.reduce((t, b) => t + b.quantity, 0);
  if (available < quantity) throw new RuleError(`Not enough stock: ${available} available, ${quantity} needed.`);
  const taken: { batch: StockBatch; quantity: number }[] = [];
  let remaining = quantity;
  for (const batch of batches) {
    if (remaining === 0) break;
    const take = Math.min(batch.quantity, remaining);
    const updated = updateRecord("stockBatches", batch.id, { quantity: batch.quantity - take }, actorId);
    insertRecord("stockMovements", { facilityId, itemType, itemId, batchId: batch.id, movementType, quantity: -take, reference, at: nowIso() }, actorId, "mov");
    taken.push({ batch: updated, quantity: take });
    remaining -= take;
  }
  return taken;
}

export interface ReceiveStockInput {
  facilityId: ID;
  itemType: "drug" | "item";
  itemId: ID;
  quantity: number;
  batchNumber: string;
  expiryDate?: ISODate;
  unitCostKobo: number;
  supplier: string;
  reference?: string;
  movementType?: "receive" | "transfer-in";
}

/** Put new stock on the shelf as a new batch. */
export function receiveStock(input: ReceiveStockInput, actorId?: ID): StockBatch {
  const user = actorId ? undefined : assertCan("inventory", "create");
  const by = actorId ?? user!.id;
  if (input.quantity <= 0) throw new RuleError("Quantity must be more than zero.");
  const batch = insertRecord(
    "stockBatches",
    {
      facilityId: input.facilityId,
      itemType: input.itemType,
      itemId: input.itemId,
      batchNumber: input.batchNumber,
      expiryDate: input.expiryDate,
      quantity: input.quantity,
      unitCostKobo: input.unitCostKobo,
      supplier: input.supplier,
      receivedAt: nowIso(),
    },
    by,
    "bat",
  );
  insertRecord(
    "stockMovements",
    { facilityId: input.facilityId, itemType: input.itemType, itemId: input.itemId, batchId: batch.id, movementType: input.movementType ?? "receive", quantity: input.quantity, reference: input.reference, at: nowIso() },
    by,
    "mov",
  );
  return batch;
}

/** Correct a batch count after a stock take, or write off expired stock. */
export function adjustStock(batchId: ID, newQuantity: number, reason: string, movementType: "adjust" | "expire" = "adjust"): StockBatch {
  const user = assertCan("inventory", "update");
  const batch = findRecord("stockBatches", batchId);
  if (!batch) throw new NotFoundError("Batch", batchId);
  if (newQuantity < 0) throw new RuleError("Quantity cannot be negative.");
  const updated = updateRecord("stockBatches", batchId, { quantity: newQuantity }, user.id);
  insertRecord("stockMovements", { facilityId: batch.facilityId, itemType: batch.itemType, itemId: batch.itemId, batchId, movementType, quantity: newQuantity - batch.quantity, reference: reason, at: nowIso() }, user.id, "mov");
  logAudit({ action: "update", resourceType: "StockBatch", resourceId: batchId, facilityId: batch.facilityId, reason, summary: `Stock adjusted from ${batch.quantity} to ${newQuantity}` });
  return updated;
}

export function itemName(line: Pick<RequestLine, "itemType" | "itemId">): string {
  if (line.itemType === "drug") {
    const drug = findDrug(line.itemId);
    return drug ? `${drug.genericName} ${drug.strength}` : line.itemId;
  }
  return findInventoryItem(line.itemId)?.name ?? line.itemId;
}

// ─── Requisitions (department asks the store) ───────────────────────────

export function getRequisitions(scope?: FacilityScope): Requisition[] {
  assertCan("inventory", "view");
  const ids = resolveScope(scope);
  return activeOnly(listRecords("requisitions")).filter((r) => ids.includes(r.facilityId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function createRequisition(departmentId: ID, lines: RequestLine[], facilityId?: ID): Requisition {
  const user = assertCan("inventory", "create");
  const facility = requireFacility(facilityId);
  if (lines.length === 0) throw new RuleError("Add at least one item.");
  const count = listRecords("requisitions").length;
  return insertRecord("requisitions", { facilityId: facility, requisitionNumber: `REQ-${pad(301 + count, 5)}`, departmentId, lines, requisitionStatus: "submitted", requestedBy: user.id }, user.id, "req");
}

export function decideRequisition(id: ID, approve: boolean): Requisition {
  const user = assertCan("inventory", "approve");
  const req = findRecord("requisitions", id);
  if (!req) throw new NotFoundError("Requisition", id);
  if (req.requisitionStatus !== "submitted") throw new RuleError("Only submitted requisitions can be approved or rejected.");
  return updateRecord("requisitions", id, { requisitionStatus: approve ? "approved" : "rejected" }, user.id);
}

/** Hand the items over: stock leaves the store. */
export function issueRequisition(id: ID): Requisition {
  const user = assertCan("inventory", "update");
  const req = findRecord("requisitions", id);
  if (!req) throw new NotFoundError("Requisition", id);
  if (req.requisitionStatus !== "approved") throw new RuleError("Approve the requisition before issuing it.");
  for (const line of req.lines) takeStock(req.facilityId, line.itemType, line.itemId, line.quantity, "issue", req.requisitionNumber, user.id);
  return updateRecord("requisitions", id, { requisitionStatus: "issued" }, user.id);
}

// ─── Purchase orders (buying from suppliers) ────────────────────────────

export function getPurchaseOrders(scope?: FacilityScope): PurchaseOrder[] {
  assertCan("procurement", "view");
  const ids = resolveScope(scope);
  return activeOnly(listRecords("purchaseOrders")).filter((p) => ids.includes(p.facilityId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function createPurchaseOrder(supplier: string, lines: (RequestLine & { unitCostKobo: number })[], facilityId?: ID): PurchaseOrder {
  const user = assertCan("procurement", "create");
  const facility = requireFacility(facilityId);
  if (lines.length === 0) throw new RuleError("Add at least one item.");
  const count = listRecords("purchaseOrders").length;
  return insertRecord(
    "purchaseOrders",
    { facilityId: facility, poNumber: `PO-${pad(1201 + count, 5)}`, supplier, lines, totalKobo: sumKobo(lines.map((l) => l.unitCostKobo * l.quantity)), poStatus: "draft" },
    user.id,
    "po",
  );
}

export function sendPurchaseOrder(id: ID): PurchaseOrder {
  const user = assertCan("procurement", "approve");
  const po = findRecord("purchaseOrders", id);
  if (!po || po.poStatus !== "draft") throw new RuleError("Only draft purchase orders can be sent.");
  return updateRecord("purchaseOrders", id, { poStatus: "sent" }, user.id);
}

/** Goods arrive: each line becomes a new batch (expiry 18 months out for the demo). */
export function receivePurchaseOrder(id: ID): PurchaseOrder {
  const user = assertCan("procurement", "update");
  const po = findRecord("purchaseOrders", id);
  if (!po) throw new NotFoundError("Purchase order", id);
  if (po.poStatus !== "sent" && po.poStatus !== "partly-received") throw new RuleError("Send the purchase order before receiving goods.");
  po.lines.forEach((line, i) => {
    receiveStock(
      {
        facilityId: po.facilityId,
        itemType: line.itemType,
        itemId: line.itemId,
        quantity: line.quantity,
        batchNumber: `${po.poNumber}-${i + 1}`,
        expiryDate: line.itemType === "drug" ? addDaysIso(new Date(), 540).slice(0, 10) : undefined,
        unitCostKobo: line.unitCostKobo,
        supplier: po.supplier,
        reference: po.poNumber,
      },
      user.id,
    );
  });
  return updateRecord("purchaseOrders", id, { poStatus: "received" }, user.id);
}

// ─── Transfers between facilities ───────────────────────────────────────

export function getTransfers(scope?: FacilityScope): StockTransfer[] {
  assertCan("inventory", "view");
  const ids = resolveScope(scope);
  return activeOnly(listRecords("stockTransfers"))
    .filter((t) => ids.includes(t.facilityId) || ids.includes(t.toFacilityId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Ask another facility to send stock. `fromFacilityId` sends to `toFacilityId`. */
export function requestTransfer(fromFacilityId: ID, toFacilityId: ID, lines: RequestLine[]): StockTransfer {
  const user = assertCan("inventory", "create");
  if (fromFacilityId === toFacilityId) throw new RuleError("Pick two different facilities.");
  const count = listRecords("stockTransfers").length;
  return insertRecord("stockTransfers", { facilityId: fromFacilityId, toFacilityId, transferNumber: `TRF-${pad(41 + count, 4)}`, lines, transferStatus: "requested" }, user.id, "trf");
}

/** The sending store packs the items: stock leaves the sender. */
export function dispatchTransfer(id: ID): StockTransfer {
  const user = assertCan("inventory", "approve");
  const transfer = findRecord("stockTransfers", id);
  if (!transfer || transfer.transferStatus !== "requested") throw new RuleError("Only requested transfers can be dispatched.");
  for (const line of transfer.lines) takeStock(transfer.facilityId, line.itemType, line.itemId, line.quantity, "transfer-out", transfer.transferNumber, user.id);
  return updateRecord("stockTransfers", id, { transferStatus: "in-transit" }, user.id);
}

/** The receiving store signs for the items: new batches appear there. */
export function receiveTransfer(id: ID): StockTransfer {
  const user = assertCan("inventory", "update");
  const transfer = findRecord("stockTransfers", id);
  if (!transfer || transfer.transferStatus !== "in-transit") throw new RuleError("Only transfers in transit can be received.");
  transfer.lines.forEach((line, i) => {
    const drug = line.itemType === "drug" ? findDrug(line.itemId) : undefined;
    receiveStock(
      {
        facilityId: transfer.toFacilityId,
        itemType: line.itemType,
        itemId: line.itemId,
        quantity: line.quantity,
        batchNumber: `${transfer.transferNumber}-${i + 1}`,
        expiryDate: drug ? addDaysIso(new Date(), 365).slice(0, 10) : undefined,
        unitCostKobo: drug ? Math.round(drug.priceKobo * 0.65) : (findInventoryItem(line.itemId)?.unitCostKobo ?? 0),
        supplier: `Transfer from ${findRecord("facilities", transfer.facilityId)?.name ?? "another facility"}`,
        reference: transfer.transferNumber,
        movementType: "transfer-in",
      },
      user.id,
    );
  });
  return updateRecord("stockTransfers", id, { transferStatus: "received" }, user.id);
}
