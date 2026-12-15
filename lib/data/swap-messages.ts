/**
 * Shift swaps in staff chat. A swap request shows up as a card in the direct
 * chat between the two colleagues; each later step adds a short "system" line
 * (no sender, never counted as unread). The roster rules live in roster-swaps.ts,
 * which calls these functions after it has saved the swap.
 */
import type { Communication, ID, Practitioner, ShiftSwapRequest } from "@/lib/types";
import { personLabel } from "@/lib/permissions";
import { nowIso } from "@/lib/utils/time";
import { canMessage } from "./messaging-groups";
import { activeOnly, findRecord, insertRecord, listRecords } from "./records";
import { staffName } from "./staff";

/** Both colleagues must be able to use chat, otherwise the roster action simply goes ahead without a chat post. */
function bothCanMessage(swap: ShiftSwapRequest): boolean {
  const from = findRecord("practitioners", swap.fromPractitionerId);
  const to = findRecord("practitioners", swap.toPractitionerId);
  return !!from && !!to && canMessage(from) && canMessage(to);
}

/** The direct chat between the two colleagues; made if they have never messaged. */
function directChatFor(swap: ShiftSwapRequest, actorId: ID): ID {
  const pair: [ID, ID] = [swap.fromPractitionerId, swap.toPractitionerId];
  const existing = activeOnly(listRecords("conversations")).find((c) => c.kind === "direct" && pair.every((id) => c.memberIds.includes(id)));
  if (existing) return existing.id;
  return insertRecord("conversations", { facilityId: swap.facilityId, kind: "direct", memberIds: pair }, actorId, "conv").id;
}

/** The card, sent by the person asking. It counts as unread for the colleague. */
export function postSwapCard(swap: ShiftSwapRequest, actorId: ID): Communication | undefined {
  if (!bothCanMessage(swap)) return undefined;
  return insertRecord(
    "communications",
    {
      resourceType: "Communication", facilityId: swap.facilityId, category: "swap", priority: "routine",
      conversationId: directChatFor(swap, actorId), senderId: swap.fromPractitionerId, sent: nowIso(),
      text: `Asked to swap a shift. Reason: ${swap.reason}.`, aboutSwapId: swap.id,
    },
    actorId,
    "comm",
  );
}

/** A short status line in the same chat. No senderId, so it is never unread. */
export function postSwapLine(swap: ShiftSwapRequest, text: string, actorId: ID): Communication | undefined {
  if (!bothCanMessage(swap)) return undefined;
  return insertRecord(
    "communications",
    {
      resourceType: "Communication", facilityId: swap.facilityId, category: "system", priority: "routine",
      conversationId: directChatFor(swap, actorId), sent: nowIso(), text,
    },
    actorId,
    "comm",
  );
}

/** First name only, for short lines such as "Maryam accepted the swap". */
export function firstNameOf(p: Pick<Practitioner, "name">): string {
  return p.name.given;
}

/** "Approved by Matron (chief nurse) Bukola Afolabi" style label for the manager. */
export function managerLine(approved: boolean, manager: Practitioner, note?: string): string {
  const who = `${personLabel(manager)} ${staffName(manager)}`;
  return approved ? `Approved by ${who}` : `Not approved by ${who}: ${note ?? ""}`;
}
