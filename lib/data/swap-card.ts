/** What a swap card in chat shows. It reads the live swap record every time, so the card never goes stale. */
import type { ID, ShiftSwapRequest } from "@/lib/types";
import { richTextToPlain } from "@/lib/utils/rich-text";
import { PermissionError, NotFoundError } from "./errors";
import { findRecord } from "./records";
import { type RosterConflict, SHIFT_HOURS } from "./roster";
import { swapConflicts } from "./roster-swaps";
import { requireUser } from "./session";
import { staffName } from "./staff";

export interface SwapCardView {
  swapId: ID;
  shiftDate: string;
  shiftType: string;
  reason: string;
  status: ShiftSwapRequest["swapStatus"];
  fromName: string;
  toName: string;
  canRespond: boolean;
  conflicts: RosterConflict[];
}

export function getSwapCard(swapId: ID): SwapCardView {
  const user = requireUser();
  const swap = findRecord("swapRequests", swapId);
  if (!swap) throw new NotFoundError("Swap request", swapId);
  // Only the two colleagues are in the chat the card sits in
  if (swap.fromPractitionerId !== user.id && swap.toPractitionerId !== user.id) throw new PermissionError("This swap is between other people.");
  const shift = findRecord("shifts", swap.shiftId);
  const from = findRecord("practitioners", swap.fromPractitionerId);
  const to = findRecord("practitioners", swap.toPractitionerId);
  return {
    swapId,
    shiftDate: shift?.date ?? "",
    shiftType: shift ? SHIFT_HOURS[shift.shiftType].label : "",
    // The card shows the reason inline ("Reason: …"), so formatting is dropped
    reason: richTextToPlain(swap.reason),
    status: swap.swapStatus,
    fromName: from ? staffName(from) : "Former colleague",
    toName: to ? staffName(to) : "Former colleague",
    // Only the colleague who was asked, and only while the answer is still open
    canRespond: swap.toPractitionerId === user.id && swap.swapStatus === "pending",
    conflicts: swapConflicts(swap),
  };
}
