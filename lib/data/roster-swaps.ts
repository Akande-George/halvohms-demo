/**
 * Shift swaps. A staff member asks a colleague (same role, same facility) to
 * take one of their future shifts. The colleague accepts or declines; then
 * the roster manager approves (the shift moves) or rejects with a reason.
 */
import type { FacilityScope, ID, ShiftSwapRequest } from "@/lib/types";
import { can } from "@/lib/permissions";
import { formatDate, lagosDate, nowIso } from "@/lib/utils/time";
import { assertCan, assertFacilityAccess, resolveScope } from "./access";
import { logAudit } from "./audit";
import { NotFoundError, PermissionError, RuleError } from "./errors";
import { activeOnly, findRecord, insertRecord, listRecords, updateRecord } from "./records";
import { checkShift, isRosterable, SHIFT_HOURS, type RosterConflict } from "./roster";
import { swapDecisionSchema, swapRequestSchema, type SwapDecisionInput, type SwapRequestInput } from "./schemas";
import { requireUser } from "./session";
import { firstNameOf, managerLine, postSwapCard, postSwapLine } from "./swap-messages";
import { staffName } from "./staff";
import { assertManages, teamIds } from "./teams";

const OPEN: ShiftSwapRequest["swapStatus"][] = ["pending", "accepted"];

/** Roster managers see every swap at their facilities; everyone else only swaps they are part of. */
export function getSwapRequests(scope?: FacilityScope): ShiftSwapRequest[] {
  const user = assertCan("roster", "view");
  const ids = resolveScope(scope);
  const manager = can(user, "roster", "approve");
  // Heads only manage swaps in their own team
  const team = manager ? teamIds(user, "roster") : null;
  return activeOnly(listRecords("swapRequests"))
    .filter((s) => ids.includes(s.facilityId))
    .filter((s) => (manager && (!team || team.has(s.fromPractitionerId))) || s.fromPractitionerId === user.id || s.toPractitionerId === user.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** What would go wrong if the colleague took this shift (shown to them and to the manager). */
export function swapConflicts(swap: Pick<ShiftSwapRequest, "shiftId" | "toPractitionerId">): RosterConflict[] {
  const shift = findRecord("shifts", swap.shiftId);
  if (!shift) return [];
  return checkShift({ practitionerId: swap.toPractitionerId, date: shift.date, shiftType: shift.shiftType });
}

/** Colleagues who could take a shift: same role, same facility, can be rostered. */
export function swapColleagues(shiftId: ID): { id: ID; name: string; conflicts: RosterConflict[] }[] {
  const user = requireUser();
  const shift = findRecord("shifts", shiftId);
  if (!shift) return [];
  return activeOnly(listRecords("practitioners"))
    .filter((p) => p.id !== user.id && p.role === user.role && p.employmentStatus === "active" && isRosterable(p) && p.facilityIds.includes(shift.facilityId))
    .map((p) => ({ id: p.id, name: staffName(p), conflicts: swapConflicts({ shiftId, toPractitionerId: p.id }) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function requestSwap(input: SwapRequestInput): ShiftSwapRequest {
  const user = assertCan("roster", "view");
  const data = swapRequestSchema.parse(input);
  const shift = findRecord("shifts", data.shiftId);
  if (!shift || shift.recordStatus !== "active") throw new NotFoundError("Shift", data.shiftId);
  if (shift.practitionerId !== user.id) throw new PermissionError("You can only swap your own shifts.");
  if (shift.date <= lagosDate()) throw new RuleError("Only future shifts can be swapped. For today, speak to your manager.");
  if (data.toPractitionerId === user.id) throw new RuleError("Choose a colleague.");
  const colleague = findRecord("practitioners", data.toPractitionerId);
  if (!colleague || colleague.role !== user.role || colleague.employmentStatus !== "active" || !colleague.facilityIds.includes(shift.facilityId)) {
    throw new RuleError("Choose a colleague in the same role at this facility.");
  }
  const open = activeOnly(listRecords("swapRequests")).some((s) => s.shiftId === shift.id && OPEN.includes(s.swapStatus));
  if (open) throw new RuleError("There is already a swap request open for this shift.");
  const block = swapConflicts(data).find((c) => c.severity === "block");
  if (block) throw new RuleError(block.message);
  const swap = insertRecord("swapRequests", { facilityId: shift.facilityId, shiftId: shift.id, fromPractitionerId: user.id, toPractitionerId: colleague.id, reason: data.reason, swapStatus: "pending" }, user.id, "swp");
  logAudit({ action: "create", resourceType: "ShiftSwapRequest", resourceId: swap.id, facilityId: shift.facilityId, summary: `Asked ${staffName(colleague)} to take the ${SHIFT_HOURS[shift.shiftType].label.toLowerCase()} shift on ${formatDate(shift.date)}` });
  // The chat post is a side effect: it is skipped (not failed) if either colleague cannot use chat
  postSwapCard(swap, user.id);
  return swap;
}

function loadSwap(id: ID): ShiftSwapRequest {
  const swap = findRecord("swapRequests", id);
  if (!swap) throw new NotFoundError("Swap request", id);
  return swap;
}

/** The colleague agrees to take the shift, or declines. */
export function respondToSwap(id: ID, accept: boolean): ShiftSwapRequest {
  const user = requireUser();
  const swap = loadSwap(id);
  if (swap.toPractitionerId !== user.id) throw new PermissionError("Only the colleague who was asked can answer.");
  if (swap.swapStatus !== "pending") throw new RuleError("This swap has already been answered.");
  if (accept) {
    const block = swapConflicts(swap).find((c) => c.severity === "block");
    if (block) throw new RuleError(block.message);
  }
  const updated = updateRecord("swapRequests", id, { swapStatus: accept ? "accepted" : "declined", respondedAt: nowIso() }, user.id);
  logAudit({ action: "status-change", resourceType: "ShiftSwapRequest", resourceId: id, facilityId: swap.facilityId, summary: `Swap ${accept ? "accepted" : "declined"} by ${staffName(user)}` });
  postSwapLine(updated, `${firstNameOf(user)} ${accept ? "accepted" : "declined"} the swap`, user.id);
  return updated;
}

/** The person who asked withdraws, before the manager decides. */
export function cancelSwap(id: ID): ShiftSwapRequest {
  const user = requireUser();
  const swap = loadSwap(id);
  if (swap.fromPractitionerId !== user.id) throw new PermissionError("Only the person who asked can cancel the swap.");
  if (!OPEN.includes(swap.swapStatus)) throw new RuleError("This swap has already been decided.");
  const updated = updateRecord("swapRequests", id, { swapStatus: "cancelled" }, user.id);
  logAudit({ action: "status-change", resourceType: "ShiftSwapRequest", resourceId: id, facilityId: swap.facilityId, summary: "Swap request cancelled" });
  postSwapLine(updated, `Swap cancelled by ${firstNameOf(user)}`, user.id);
  return updated;
}

/** The roster manager approves (the shift moves to the colleague) or rejects with a reason. */
export function decideSwap(id: ID, input: SwapDecisionInput): ShiftSwapRequest {
  const user = assertCan("roster", "approve");
  const { approve, note } = swapDecisionSchema.parse(input);
  const swap = loadSwap(id);
  assertFacilityAccess(user, swap.facilityId, "That swap request");
  if (swap.fromPractitionerId === user.id || swap.toPractitionerId === user.id) throw new RuleError("Someone else must decide a swap you are part of.");
  assertManages(user, findRecord("practitioners", swap.fromPractitionerId), "roster");
  if (swap.swapStatus === "pending") throw new RuleError("The colleague has not agreed to the swap yet.");
  if (swap.swapStatus !== "accepted") throw new RuleError("This swap has already been decided.");
  const shift = findRecord("shifts", swap.shiftId);
  if (!shift) throw new NotFoundError("Shift", swap.shiftId);
  if (approve) {
    // A shift removed or moved since the request cannot be swapped; reject instead
    if (shift.recordStatus !== "active" || shift.practitionerId !== swap.fromPractitionerId) throw new RuleError("The shift has changed since the swap was asked for. Reject it and ask again.");
    if (shift.date < lagosDate()) throw new RuleError("This shift is in the past.");
    const block = swapConflicts(swap).find((c) => c.severity === "block");
    if (block) throw new RuleError(block.message);
    updateRecord("shifts", shift.id, { practitionerId: swap.toPractitionerId, swapId: swap.id }, user.id);
  }
  const updated = updateRecord("swapRequests", id, { swapStatus: approve ? "approved" : "rejected", decidedBy: user.id, decidedAt: nowIso(), decisionNote: note }, user.id);
  logAudit({ action: "status-change", resourceType: "ShiftSwapRequest", resourceId: id, facilityId: swap.facilityId, reason: note, summary: `Swap ${approve ? "approved, shift moved" : "rejected"} (${formatDate(shift.date)} ${SHIFT_HOURS[shift.shiftType].label.toLowerCase()})` });
  postSwapLine(updated, managerLine(approve, user, note), user.id);
  return updated;
}
