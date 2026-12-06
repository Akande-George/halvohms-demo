/** Words and colours for shifts, swaps and roster conflicts. */
import type { Tone } from "@/components/atoms/status-badge";
import type { ConflictKind } from "@/lib/data";
import type { ShiftType, SwapStatus } from "@/lib/types";

/** Each shift type has its own colour and a short label that fits a grid cell. */
export const SHIFT_STYLE: Record<ShiftType, { short: string; chip: string }> = {
  morning: { short: "Morn", chip: "bg-info-tint text-info-foreground border-info/25" },
  afternoon: { short: "Aft", chip: "bg-accent text-accent-foreground border-primary/20" },
  night: { short: "Night", chip: "bg-violet-tint text-violet-foreground border-violet/25" },
};

export const SWAP_STATUS: Record<SwapStatus, { label: string; tone: Tone }> = {
  pending: { label: "Waiting for colleague", tone: "warn" },
  accepted: { label: "Waiting for manager", tone: "info" },
  declined: { label: "Declined", tone: "neutral" },
  approved: { label: "Approved", tone: "ok" },
  rejected: { label: "Rejected", tone: "danger" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

export const CONFLICT_KIND: Record<ConflictKind, string> = {
  inactive: "Not working here",
  "on-leave": "On leave",
  licence: "Licence expired",
  duplicate: "Same shift twice",
  "double-booked": "Two shifts in a day",
  "no-rest": "No rest after nights",
  "too-many": "Too many shifts",
  "on-call-clash": "On call and on nights",
};
