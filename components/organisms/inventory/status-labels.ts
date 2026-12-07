/** Words and colours for stock request statuses and movement types. */
import type { Tone } from "@/components/atoms/status-badge";
import type { PurchaseOrder, Requisition, StockMovementType, StockTransfer } from "@/lib/types";

export const REQUISITION_STATUS: Record<Requisition["requisitionStatus"], { label: string; tone: Tone }> = {
  submitted: { label: "Waiting for approval", tone: "warn" },
  approved: { label: "Approved, to issue", tone: "brand" },
  issued: { label: "Issued", tone: "ok" },
  rejected: { label: "Rejected", tone: "neutral" },
};

export const ORDER_STATUS: Record<PurchaseOrder["poStatus"], { label: string; tone: Tone }> = {
  draft: { label: "Draft", tone: "neutral" },
  sent: { label: "Sent to supplier", tone: "info" },
  "partly-received": { label: "Part received", tone: "warn" },
  received: { label: "Received", tone: "ok" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

export const TRANSFER_STATUS: Record<StockTransfer["transferStatus"], { label: string; tone: Tone }> = {
  requested: { label: "Requested", tone: "warn" },
  "in-transit": { label: "On the way", tone: "info" },
  received: { label: "Received", tone: "ok" },
  rejected: { label: "Rejected", tone: "neutral" },
};

export const MOVEMENT_TYPE: Record<StockMovementType, { label: string; tone: Tone }> = {
  receive: { label: "Received", tone: "ok" },
  dispense: { label: "Dispensed", tone: "brand" },
  issue: { label: "Issued to ward", tone: "brand" },
  "patient-use": { label: "Used for a patient", tone: "brand" },
  "transfer-out": { label: "Sent to facility", tone: "info" },
  "transfer-in": { label: "From facility", tone: "info" },
  adjust: { label: "Stock count", tone: "warn" },
  expire: { label: "Expired, written off", tone: "danger" },
};

/** Supply categories in plain words. */
export const CATEGORY_LABEL: Record<string, string> = {
  drug: "Drug",
  consumable: "Consumable",
  reagent: "Lab reagent",
  linen: "Linen",
  equipment: "Equipment",
  stationery: "Stationery",
};
