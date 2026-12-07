/**
 * Procurement: how stock moves between people and places.
 *
 * - Requisition: a department asks its store → approved or rejected → issued.
 * - Purchase order: the store buys from a supplier → sent → goods received
 *   (in one or several deliveries, each becoming a batch with its own expiry).
 * - Transfer: one facility asks another to send stock → the sender dispatches
 *   (stock leaves, batch by batch) → the receiver signs (same batches arrive).
 *
 * Stock is checked for every line before anything moves, so nothing is half done.
 */
import type { FacilityScope, ID, PurchaseOrder, RequestLine, Requisition, StockTransfer } from "@/lib/types";
import { roleCan } from "@/lib/permissions";
import { headedDepartments } from "./teams";
import { findDrug, findInventoryItem } from "./catalogue";
import { pad } from "@/lib/utils/ids";
import { formatNaira, nairaToKobo, sumKobo } from "@/lib/utils/money";
import { addDaysIso, lagosDate, nowIso } from "@/lib/utils/time";
import { assertCan, assertFacilityAccess, requireFacility, resolveScope } from "./access";
import { logAudit } from "./audit";
import { NotFoundError, PermissionError, RuleError } from "./errors";
import { assertEnoughStock, itemName, receiveStock, takeStock, usualUnitCost } from "./inventory";
import { activeOnly, findRecord, insertRecord, listRecords, updateRecord } from "./records";
import {
  deliveryLineSchema,
  purchaseOrderSchema,
  requisitionSchema,
  stockReasonSchema,
  transferRequestSchema,
  type DeliveryLineInput,
  type PurchaseOrderInput,
  type RequisitionInput,
  type TransferRequestInput,
} from "./schemas";

/** Every line must name a real drug or supply item. */
function assertKnownItems(lines: RequestLine[]): void {
  for (const l of lines) {
    const known = l.itemType === "drug" ? findDrug(l.itemId) : findInventoryItem(l.itemId);
    if (!known) throw new RuleError("Choose items from the catalogue.");
    // Archived items cannot be ordered any more
    if (known.recordStatus !== "active") throw new RuleError(`${"genericName" in known ? known.genericName : known.name} has been archived. Choose another item.`);
  }
}

// ─── Requisitions (department asks the store) ───────────────────────────

export function getRequisitions(scope?: FacilityScope): Requisition[] {
  assertCan("inventory", "view");
  const ids = resolveScope(scope);
  return activeOnly(listRecords("requisitions"))
    .filter((r) => ids.includes(r.facilityId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function createRequisition(input: RequisitionInput, facilityId?: ID): Requisition {
  const user = assertCan("inventory", "create");
  const data = requisitionSchema.parse(input);
  const facility = requireFacility(facilityId);
  const department = findRecord("departments", data.departmentId);
  if (!department || department.facilityId !== facility) throw new RuleError("Choose a department at this facility.");
  assertKnownItems(data.lines);
  const count = listRecords("requisitions").length;
  const req = insertRecord(
    "requisitions",
    { facilityId: facility, requisitionNumber: `REQ-${pad(301 + count, 5)}`, departmentId: department.id, lines: data.lines, note: data.note || undefined, requisitionStatus: "submitted", requestedBy: user.id },
    user.id,
    "req",
  );
  logAudit({ action: "create", resourceType: "Requisition", resourceId: req.id, facilityId: facility, summary: `${req.requisitionNumber} for ${department.name}: ${data.lines.length} item(s)` });
  return req;
}

function loadRequisition(id: ID): Requisition {
  const req = findRecord("requisitions", id);
  if (!req) throw new NotFoundError("Requisition", id);
  return req;
}

/** Transfers between facilities are store work: the role must allow it, not just a senior level. */
function assertStoreRole() {
  const user = assertCan("inventory", "approve");
  if (!roleCan(user.role, "inventory", "approve")) throw new PermissionError("Only the store can dispatch or reject transfers.");
  return user;
}

/** A person's home department plus any they head. */
export function ownDepartments(user: { id: ID; departmentId?: ID }): ID[] {
  return [...(user.departmentId ? [user.departmentId] : []), ...headedDepartments(user.id)];
}

/** Store approves or rejects. Nobody approves their own request; a rejection says why. */
export function decideRequisition(id: ID, input: { approve: boolean; reason?: string }): Requisition {
  const user = assertCan("inventory", "approve");
  const req = loadRequisition(id);
  assertFacilityAccess(user, req.facilityId, "That requisition");
  if (req.requisitionStatus !== "submitted") throw new RuleError("This requisition has already been decided.");
  if (req.requestedBy === user.id) throw new RuleError("You cannot approve or reject your own requisition.");
  // A senior or head (not the store) may only decide requests from their own department(s)
  if (!roleCan(user.role, "inventory", "approve") && !ownDepartments(user).includes(req.departmentId)) throw new PermissionError("You can only decide supply requests from your own department.");
  const reason = input.approve ? undefined : stockReasonSchema.parse({ reason: input.reason ?? "" }).reason;
  const updated = updateRecord("requisitions", id, { requisitionStatus: input.approve ? "approved" : "rejected", decidedBy: user.id, decidedAt: nowIso(), decisionNote: reason }, user.id);
  logAudit({ action: "status-change", resourceType: "Requisition", resourceId: id, facilityId: req.facilityId, reason, summary: `${req.requisitionNumber} ${input.approve ? "approved" : "rejected"}` });
  return updated;
}

/** Hand the items over: stock leaves the store, earliest expiry first. */
export function issueRequisition(id: ID): Requisition {
  const user = assertCan("inventory", "update");
  const req = loadRequisition(id);
  assertFacilityAccess(user, req.facilityId, "That requisition");
  if (req.requisitionStatus !== "approved") throw new RuleError("Approve the requisition before issuing it.");
  assertEnoughStock(req.facilityId, req.lines);
  for (const line of req.lines) takeStock(req.facilityId, line.itemType, line.itemId, line.quantity, "issue", req.requisitionNumber, user.id);
  const updated = updateRecord("requisitions", id, { requisitionStatus: "issued", issuedBy: user.id, issuedAt: nowIso() }, user.id);
  logAudit({ action: "status-change", resourceType: "Requisition", resourceId: id, facilityId: req.facilityId, summary: `${req.requisitionNumber} issued` });
  return updated;
}

// ─── Purchase orders (buying from suppliers) ────────────────────────────

export function getPurchaseOrders(scope?: FacilityScope): PurchaseOrder[] {
  assertCan("procurement", "view");
  const ids = resolveScope(scope);
  return activeOnly(listRecords("purchaseOrders"))
    .filter((p) => ids.includes(p.facilityId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function createPurchaseOrder(input: PurchaseOrderInput, facilityId?: ID): PurchaseOrder {
  const user = assertCan("procurement", "create");
  const data = purchaseOrderSchema.parse(input);
  const facility = requireFacility(facilityId);
  assertKnownItems(data.lines);
  const lines = data.lines.map((l) => ({ itemType: l.itemType, itemId: l.itemId, quantity: l.quantity, unitCostKobo: nairaToKobo(l.unitCostNaira), receivedQuantity: 0 }));
  const count = listRecords("purchaseOrders").length;
  const po = insertRecord(
    "purchaseOrders",
    { facilityId: facility, poNumber: `PO-${pad(1201 + count, 5)}`, supplier: data.supplier, lines, totalKobo: sumKobo(lines.map((l) => l.unitCostKobo * l.quantity)), poStatus: "draft" },
    user.id,
    "po",
  );
  logAudit({ action: "create", resourceType: "PurchaseOrder", resourceId: po.id, facilityId: facility, summary: `${po.poNumber} to ${po.supplier}: ${formatNaira(po.totalKobo)}` });
  return po;
}

function loadOrder(id: ID): PurchaseOrder {
  const po = findRecord("purchaseOrders", id);
  if (!po) throw new NotFoundError("Purchase order", id);
  return po;
}

/** Approve a draft and send it to the supplier. */
export function sendPurchaseOrder(id: ID): PurchaseOrder {
  const user = assertCan("procurement", "approve");
  const po = loadOrder(id);
  assertFacilityAccess(user, po.facilityId, "That purchase order");
  if (po.poStatus !== "draft") throw new RuleError("Only draft purchase orders can be sent.");
  const updated = updateRecord("purchaseOrders", id, { poStatus: "sent", sentBy: user.id, sentAt: nowIso() }, user.id);
  logAudit({ action: "status-change", resourceType: "PurchaseOrder", resourceId: id, facilityId: po.facilityId, summary: `${po.poNumber} sent to ${po.supplier}` });
  return updated;
}

/** Cancel an order nothing has arrived on yet. Kept on record with the reason. */
export function cancelPurchaseOrder(id: ID, input: { reason: string }): PurchaseOrder {
  const user = assertCan("procurement", "approve");
  const { reason } = stockReasonSchema.parse(input);
  const po = loadOrder(id);
  assertFacilityAccess(user, po.facilityId, "That purchase order");
  if (po.poStatus !== "draft" && po.poStatus !== "sent") throw new RuleError("Goods have already arrived on this order, so it cannot be cancelled.");
  const updated = updateRecord("purchaseOrders", id, { poStatus: "cancelled", cancelReason: reason }, user.id);
  logAudit({ action: "status-change", resourceType: "PurchaseOrder", resourceId: id, facilityId: po.facilityId, reason, summary: `${po.poNumber} cancelled` });
  return updated;
}

/** How many of a line are still to come. */
export function outstandingQuantity(line: PurchaseOrder["lines"][number]): number {
  return Math.max(0, line.quantity - (line.receivedQuantity ?? 0));
}

/**
 * Goods received note: record what arrived today. Each line with a quantity
 * becomes a new batch. Drugs need a batch number and an expiry date in the future.
 */
export function receivePurchaseOrder(id: ID, deliveries: DeliveryLineInput[]): PurchaseOrder {
  const user = assertCan("procurement", "update");
  const po = loadOrder(id);
  assertFacilityAccess(user, po.facilityId, "That purchase order");
  if (po.poStatus !== "sent" && po.poStatus !== "partly-received") throw new RuleError("Send the purchase order before receiving goods.");
  const today = lagosDate();
  const parsed = deliveries.map((d) => deliveryLineSchema.parse(d)).filter((d) => d.quantity > 0);
  if (parsed.length === 0) throw new RuleError("Enter the quantity that arrived for at least one item.");

  // Check every line first, then receive
  for (const d of parsed) {
    const line = po.lines[d.lineIndex];
    if (!line) throw new RuleError("That line is not on this order.");
    const name = itemName(line);
    if (d.quantity > outstandingQuantity(line)) throw new RuleError(`${name}: only ${outstandingQuantity(line)} still to come.`);
    if (line.itemType === "drug") {
      if (!d.batchNumber) throw new RuleError(`${name}: enter the batch number from the pack.`);
      if (!d.expiryDate) throw new RuleError(`${name}: enter the expiry date from the pack.`);
    }
    if (d.expiryDate && d.expiryDate <= today) throw new RuleError(`${name}: this batch has already expired. Do not accept it.`);
  }
  const lines = po.lines.map((l) => ({ ...l }));
  for (const d of parsed) {
    const line = lines[d.lineIndex];
    receiveStock(
      {
        facilityId: po.facilityId,
        itemType: line.itemType,
        itemId: line.itemId,
        quantity: d.quantity,
        batchNumber: d.batchNumber || `${po.poNumber}-${d.lineIndex + 1}`,
        expiryDate: d.expiryDate,
        unitCostKobo: line.unitCostKobo,
        supplier: po.supplier,
        reference: po.poNumber,
      },
      user.id,
    );
    line.receivedQuantity = (line.receivedQuantity ?? 0) + d.quantity;
  }
  const complete = lines.every((l) => outstandingQuantity(l) === 0);
  const updated = updateRecord("purchaseOrders", id, { lines, poStatus: complete ? "received" : "partly-received" }, user.id);
  logAudit({ action: "update", resourceType: "PurchaseOrder", resourceId: id, facilityId: po.facilityId, summary: `Goods received on ${po.poNumber}: ${parsed.map((d) => `${d.quantity} × ${itemName(po.lines[d.lineIndex])}`).join(", ")}` });
  return updated;
}

// ─── Transfers between facilities ───────────────────────────────────────

export function getTransfers(scope?: FacilityScope): StockTransfer[] {
  assertCan("inventory", "view");
  const ids = resolveScope(scope);
  return activeOnly(listRecords("stockTransfers"))
    .filter((t) => ids.includes(t.facilityId) || ids.includes(t.toFacilityId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** The receiving facility (where you are) asks another facility to send stock. */
export function requestTransfer(input: TransferRequestInput, toFacilityId?: ID): StockTransfer {
  // Only the store (not wards) asks another facility for stock
  const user = assertCan("inventory", "update");
  const data = transferRequestSchema.parse(input);
  const to = requireFacility(toFacilityId);
  const from = findRecord("facilities", data.fromFacilityId);
  if (!from || from.recordStatus !== "active") throw new RuleError("Choose a facility in the group to send it.");
  if (from.id === to) throw new RuleError("Choose a different facility to send it.");
  assertKnownItems(data.lines);
  const count = listRecords("stockTransfers").length;
  const transfer = insertRecord(
    "stockTransfers",
    { facilityId: from.id, toFacilityId: to, transferNumber: `TRF-${pad(41 + count, 4)}`, lines: data.lines, note: data.note || undefined, transferStatus: "requested" },
    user.id,
    "trf",
  );
  logAudit({ action: "create", resourceType: "StockTransfer", resourceId: transfer.id, facilityId: to, summary: `${transfer.transferNumber}: asked ${from.name} for ${data.lines.length} item(s)` });
  return transfer;
}

function loadTransfer(id: ID): StockTransfer {
  const transfer = findRecord("stockTransfers", id);
  if (!transfer) throw new NotFoundError("Transfer", id);
  return transfer;
}

/** The sending store packs the items: stock leaves the sender, and the batches sent are written on the transfer. */
export function dispatchTransfer(id: ID): StockTransfer {
  const user = assertStoreRole();
  const transfer = loadTransfer(id);
  assertFacilityAccess(user, transfer.facilityId, "Only the sending facility can dispatch. This transfer");
  if (transfer.transferStatus !== "requested") throw new RuleError("Only requested transfers can be dispatched.");
  assertEnoughStock(transfer.facilityId, transfer.lines);
  const dispatchedBatches = transfer.lines.flatMap((line) =>
    takeStock(transfer.facilityId, line.itemType, line.itemId, line.quantity, "transfer-out", transfer.transferNumber, user.id).map(({ batch, quantity }) => ({
      itemType: line.itemType,
      itemId: line.itemId,
      batchNumber: batch.batchNumber,
      expiryDate: batch.expiryDate,
      quantity,
      unitCostKobo: batch.unitCostKobo,
    })),
  );
  const updated = updateRecord("stockTransfers", id, { transferStatus: "in-transit", dispatchedBatches, dispatchedBy: user.id, dispatchedAt: nowIso() }, user.id);
  logAudit({ action: "status-change", resourceType: "StockTransfer", resourceId: id, facilityId: transfer.facilityId, summary: `${transfer.transferNumber} dispatched` });
  return updated;
}

/** The sending store says no (e.g. it is short itself). */
export function rejectTransfer(id: ID, input: { reason: string }): StockTransfer {
  const user = assertStoreRole();
  const { reason } = stockReasonSchema.parse(input);
  const transfer = loadTransfer(id);
  assertFacilityAccess(user, transfer.facilityId, "Only the sending facility can reject. This transfer");
  if (transfer.transferStatus !== "requested") throw new RuleError("Only requested transfers can be rejected.");
  const updated = updateRecord("stockTransfers", id, { transferStatus: "rejected", rejectReason: reason }, user.id);
  logAudit({ action: "status-change", resourceType: "StockTransfer", resourceId: id, facilityId: transfer.facilityId, reason, summary: `${transfer.transferNumber} rejected` });
  return updated;
}

/** The receiving store signs for the items: the same batches (number, expiry, cost) appear there. */
export function receiveTransfer(id: ID): StockTransfer {
  const user = assertCan("inventory", "update");
  const transfer = loadTransfer(id);
  assertFacilityAccess(user, transfer.toFacilityId, "Only the receiving facility can sign for it. This transfer");
  if (transfer.transferStatus !== "in-transit") throw new RuleError("Only transfers in transit can be received.");
  const sender = findRecord("facilities", transfer.facilityId)?.name ?? "another facility";
  // Older (seeded) transfers have no batch list: fall back to one batch per line
  const batches =
    transfer.dispatchedBatches ??
    transfer.lines.map((l, i) => ({
      itemType: l.itemType,
      itemId: l.itemId,
      batchNumber: `${transfer.transferNumber}-${i + 1}`,
      expiryDate: l.itemType === "drug" ? addDaysIso(new Date(), 365).slice(0, 10) : undefined,
      quantity: l.quantity,
      unitCostKobo: usualUnitCost(l),
    }));
  for (const b of batches) {
    receiveStock(
      {
        facilityId: transfer.toFacilityId,
        itemType: b.itemType,
        itemId: b.itemId,
        quantity: b.quantity,
        batchNumber: b.batchNumber,
        expiryDate: b.expiryDate,
        unitCostKobo: b.unitCostKobo,
        supplier: `Transfer from ${sender}`,
        reference: transfer.transferNumber,
        movementType: "transfer-in",
      },
      user.id,
    );
  }
  const updated = updateRecord("stockTransfers", id, { transferStatus: "received", receivedBy: user.id, receivedAt: nowIso() }, user.id);
  logAudit({ action: "status-change", resourceType: "StockTransfer", resourceId: id, facilityId: transfer.toFacilityId, summary: `${transfer.transferNumber} received from ${sender}` });
  return updated;
}
