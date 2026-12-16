/**
 * Stock: levels by batch, movements, counts and write-offs. Requisitions,
 * purchase orders and transfers are in procurement.ts.
 *
 * Stock always leaves from the batch that expires first ("first expiry, first out").
 */
import type {
  FacilityScope,
  ID,
  ISODate,
  Kobo,
  RequestLine,
  StockBatch,
  StockMovement,
  StockMovementType,
} from "@/lib/types";
import { allDrugs, allSupplyItems, findDrug, findInventoryItem } from "./catalogue";
import { daysUntil, lagosDate, nowIso } from "@/lib/utils/time";
import { richTextToPlain } from "@/lib/utils/rich-text";
import { assertCan, assertFacilityAccess, inFacilities, resolveScope } from "./access";
import { logAudit } from "./audit";
import { NotFoundError, RuleError } from "./errors";
import { stockCountSchema } from "./schemas";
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
    // Archived drugs and items still show while stock is left, but never raise a low-stock alert
    const catalogue = [
      ...listRecords("drugs").map((d) => ({ itemType: "drug" as const, itemId: d.id, name: `${d.genericName} ${d.strength}`, unit: d.unit, reorder: d.reorderLevel, archived: d.recordStatus !== "active" })),
      ...listRecords("supplyItems").map((i) => ({ itemType: "item" as const, itemId: i.id, name: i.name, unit: i.unit, reorder: i.reorderLevel, archived: i.recordStatus !== "active" })),
    ].filter((c) => !filter.itemType || c.itemType === filter.itemType);
    for (const item of catalogue) {
      const itemBatches = here.filter((b) => b.itemId === item.itemId);
      if (itemBatches.length === 0) continue; // not stocked at this facility
      const usable = itemBatches.filter((b) => b.quantity > 0 && (!b.expiryDate || b.expiryDate > today));
      const quantity = usable.reduce((t, b) => t + b.quantity, 0);
      const nearestExpiry = usable.map((b) => b.expiryDate).filter(Boolean).sort()[0];
      const reorderLevel = item.archived ? 0 : reorderLevelAt(facilityId, item.reorder, item.itemType);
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

/**
 * Check every line before moving anything, so a request is never half issued.
 * Throws one message naming every item that is short.
 */
export function assertEnoughStock(facilityId: ID, lines: RequestLine[]): void {
  const short = lines
    .map((l) => ({ line: l, have: availableQuantity(facilityId, l.itemId) }))
    .filter(({ line, have }) => have < line.quantity)
    .map(({ line, have }) => `${itemName(line)} (${have} in stock, ${line.quantity} needed)`);
  if (short.length) throw new RuleError(`Not enough stock: ${short.join("; ")}.`);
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
  if (user) assertFacilityAccess(user, input.facilityId, "That store");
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

/** Correct a batch count after a stock take. The difference is recorded as a movement with the reason. */
export function adjustStock(batchId: ID, input: { quantity: number | string; reason: string }): StockBatch {
  const user = assertCan("inventory", "update");
  const { quantity, reason } = stockCountSchema.parse(input);
  const batch = findRecord("stockBatches", batchId);
  if (!batch) throw new NotFoundError("Batch", batchId);
  assertFacilityAccess(user, batch.facilityId, "That batch");
  if (quantity === batch.quantity) throw new RuleError("The count is the same as the system. Nothing to change.");
  const updated = updateRecord("stockBatches", batchId, { quantity }, user.id);
  insertRecord("stockMovements", { facilityId: batch.facilityId, itemType: batch.itemType, itemId: batch.itemId, batchId, movementType: "adjust", quantity: quantity - batch.quantity, reference: richTextToPlain(reason), at: nowIso() }, user.id, "mov");
  logAudit({ action: "update", resourceType: "StockBatch", resourceId: batchId, facilityId: batch.facilityId, reason, summary: `Stock count for batch ${batch.batchNumber}: ${batch.quantity} → ${quantity}` });
  return updated;
}

/** Take an expired batch off the shelf (it is kept on record with quantity 0). */
export function writeOffExpiredStock(batchId: ID): StockBatch {
  const user = assertCan("inventory", "update");
  const batch = findRecord("stockBatches", batchId);
  if (!batch) throw new NotFoundError("Batch", batchId);
  assertFacilityAccess(user, batch.facilityId, "That batch");
  if (!batch.expiryDate || batch.expiryDate > lagosDate()) throw new RuleError("Only expired batches can be written off this way. Use a stock count for anything else.");
  if (batch.quantity === 0) throw new RuleError("This batch is already empty.");
  const updated = updateRecord("stockBatches", batchId, { quantity: 0 }, user.id);
  insertRecord("stockMovements", { facilityId: batch.facilityId, itemType: batch.itemType, itemId: batch.itemId, batchId, movementType: "expire", quantity: -batch.quantity, reference: `Expired ${batch.expiryDate}`, at: nowIso() }, user.id, "mov");
  logAudit({ action: "update", resourceType: "StockBatch", resourceId: batchId, facilityId: batch.facilityId, summary: `Wrote off ${batch.quantity} expired from batch ${batch.batchNumber}` });
  return updated;
}

export function itemName(line: Pick<RequestLine, "itemType" | "itemId">): string {
  if (line.itemType === "drug") {
    const drug = findDrug(line.itemId);
    return drug ? `${drug.genericName} ${drug.strength}` : line.itemId;
  }
  return findInventoryItem(line.itemId)?.name ?? line.itemId;
}

/** Unit of an item, e.g. "tablet" or "box of 100". */
export function itemUnit(line: Pick<RequestLine, "itemType" | "itemId">): string {
  return (line.itemType === "drug" ? findDrug(line.itemId)?.unit : findInventoryItem(line.itemId)?.unit) ?? "";
}

/** Usual buying price per unit: the item's cost, or about 65% of a drug's selling price. */
export function usualUnitCost(line: Pick<RequestLine, "itemType" | "itemId">): Kobo {
  if (line.itemType === "drug") {
    const drug = findDrug(line.itemId);
    return drug ? Math.round(drug.priceKobo * 0.65) : 0;
  }
  return findInventoryItem(line.itemId)?.unitCostKobo ?? 0;
}

export interface StockItemOption {
  itemType: "drug" | "item";
  itemId: ID;
  name: string;
  unit: string;
  unitCostKobo: Kobo;
}

/** Search the drug and supplies catalogue (for requisitions, orders and transfers). */
export function searchStockItems(query: string, limit = 8): StockItemOption[] {
  assertCan("inventory", "view");
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  const all: StockItemOption[] = [
    ...allSupplyItems().map((i) => ({ itemType: "item" as const, itemId: i.id, name: i.name, unit: i.unit, unitCostKobo: i.unitCostKobo })),
    ...allDrugs().map((d) => ({ itemType: "drug" as const, itemId: d.id, name: `${d.genericName} ${d.strength}`, unit: d.unit, unitCostKobo: Math.round(d.priceKobo * 0.65) })),
  ];
  return all.filter((o) => o.name.toLowerCase().includes(q)).slice(0, limit);
}
