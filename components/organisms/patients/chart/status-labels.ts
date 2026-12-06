/** Words and colours for record statuses shown on the chart. */
import type { Tone } from "@/components/atoms/status-badge";
import type { ClaimStatus, EncounterClass, EncounterStatus, InvoiceStatus, OrderStage, PreAuthStatus } from "@/lib/types";

export const ENCOUNTER_CLASS: Record<EncounterClass, { label: string; tone: Tone }> = {
  AMB: { label: "Outpatient", tone: "neutral" },
  EMER: { label: "Emergency", tone: "danger" },
  IMP: { label: "Inpatient", tone: "info" },
};

export const ENCOUNTER_STATUS: Record<EncounterStatus, { label: string; tone: Tone }> = {
  planned: { label: "Planned", tone: "neutral" },
  arrived: { label: "Waiting for triage", tone: "warn" },
  triaged: { label: "Ready for doctor", tone: "brand" },
  "in-progress": { label: "In progress", tone: "ok" },
  finished: { label: "Finished", tone: "neutral" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

export const ORDER_STAGE: Record<OrderStage, { label: string; tone: Tone }> = {
  ordered: { label: "Ordered", tone: "neutral" },
  "sample-collected": { label: "Sample collected", tone: "info" },
  "in-progress": { label: "In progress", tone: "info" },
  resulted: { label: "Awaiting sign-off", tone: "warn" },
  authorised: { label: "Result ready", tone: "ok" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

export const INVOICE_STATUS: Record<InvoiceStatus, { label: string; tone: Tone }> = {
  draft: { label: "Open", tone: "brand" },
  issued: { label: "Issued", tone: "warn" },
  "part-paid": { label: "Part paid", tone: "warn" },
  paid: { label: "Paid", tone: "ok" },
  void: { label: "Void", tone: "neutral" },
};

export const CLAIM_STATUS: Record<ClaimStatus, { label: string; tone: Tone }> = {
  draft: { label: "Draft", tone: "neutral" },
  submitted: { label: "Submitted", tone: "info" },
  queried: { label: "Queried", tone: "warn" },
  approved: { label: "Approved", tone: "brand" },
  rejected: { label: "Rejected", tone: "danger" },
  paid: { label: "Paid", tone: "ok" },
};

export const PREAUTH_STATUS: Record<PreAuthStatus, { label: string; tone: Tone }> = {
  requested: { label: "Waiting for HMO", tone: "info" },
  queried: { label: "HMO has a question", tone: "warn" },
  approved: { label: "Approved", tone: "ok" },
  denied: { label: "Denied", tone: "danger" },
  expired: { label: "Expired", tone: "neutral" },
};
