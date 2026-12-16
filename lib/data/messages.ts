/**
 * Staff chat: group chats (department, heads of departments, whole facility)
 * and one-to-one chats. Group chats are not stored; see messaging-groups.ts.
 * Messages are "Communication" records, so nothing is ever hard deleted:
 * a removed message is marked entered-in-error and shown as "removed".
 */
import type { Communication, Conversation, ConversationKind, FacilityScope, HandoverNote, ID, ISODateTime, Patient, Practitioner, ReadReceipt } from "@/lib/types";
import { can, personLabel } from "@/lib/permissions";
import { newId } from "@/lib/utils/ids";
import { nowIso } from "@/lib/utils/time";
import { richTextToPlain } from "@/lib/utils/rich-text";
import { assertCan, canAccessPatient, resolveScope } from "./access";
import { logAudit } from "./audit";
import { NotFoundError, PermissionError, RuleError } from "./errors";
import { shiftHandoverSchema, messageSchema, type HandoverInput } from "./messaging-schemas";
import { canMessage, groupId, groupMembers, isInGroup, parseGroupId } from "./messaging-groups";
import { patientName } from "./patients";
import { activeOnly, findRecord, insertRecord, listRecords, setRecordStatus, updateRecord } from "./records";
import { requireUser } from "./session";
import { writeCollection } from "./store";
import { staffName } from "./staff";

export interface ChatSummary {
  id: ID;
  kind: ConversationKind;
  title: string;
  subtitle: string;
  facilityId: ID;
  lastMessage?: { text: string; sent: ISODateTime };
  unread: number;
  memberCount: number;
}

export interface MessageView {
  id: ID;
  category: Communication["category"];
  sent: ISODateTime;
  mine: boolean;
  removed: boolean;
  sender?: { id: ID; name: string; label: string };
  text?: string;
  /** "hidden" when the reader may not open the patient the note is about */
  handover?: { note: HandoverNote; patient?: { id: ID; name: string; mrn: string } } | { hidden: true };
  swapId?: ID;
}

/** Message kinds that belong in a chat (and count as unread). */
const CHAT_CATEGORIES: Communication["category"][] = ["message", "handover", "swap", "system"];

function facilityCity(facilityId: ID): string {
  return findRecord("facilities", facilityId)?.address.city ?? "";
}

function departmentOf(conversationId: ID) {
  const g = parseGroupId(conversationId);
  return g?.kind === "department" ? findRecord("departments", g.refId) : undefined;
}

/** The facility a group chat belongs to. */
function groupFacility(conversationId: ID): ID | null {
  const g = parseGroupId(conversationId);
  if (!g) return null;
  if (g.kind === "department") return departmentOf(conversationId)?.facilityId ?? null;
  return g.refId;
}

function groupTitle(conversationId: ID): string {
  const g = parseGroupId(conversationId)!;
  const city = facilityCity(groupFacility(conversationId) ?? "");
  if (g.kind === "department") return `${departmentOf(conversationId)?.name ?? "Department"}, ${city}`;
  if (g.kind === "heads") return `Heads of departments, ${city}`;
  return `All staff, ${city}`;
}

function chatMessages(conversationId: ID): Communication[] {
  return listRecords("communications")
    .filter((c) => c.conversationId === conversationId && CHAT_CATEGORIES.includes(c.category))
    .sort((a, b) => a.sent.localeCompare(b.sent));
}

function myChatReceipt(userId: ID, conversationId: ID): ReadReceipt | undefined {
  return listRecords("readReceipts").find((r) => r.practitionerId === userId && r.conversationId === conversationId && !r.communicationId);
}

function unreadIn(user: Practitioner, conversationId: ID): number {
  const readAt = myChatReceipt(user.id, conversationId)?.readAt ?? "";
  return chatMessages(conversationId).filter((m) => m.recordStatus === "active" && m.category !== "system" && m.senderId !== user.id && m.sent > readAt).length;
}

/** The chat this id points to, if the signed-in user belongs to it. Throws otherwise. */
function openChat(user: Practitioner, conversationId: ID): { kind: ConversationKind; conversation?: Conversation } {
  const g = parseGroupId(conversationId);
  if (g) {
    if (!isInGroup(user, conversationId)) throw new PermissionError("You are not a member of this group.");
    return { kind: g.kind };
  }
  const conversation = findRecord("conversations", conversationId);
  if (!conversation || conversation.recordStatus !== "active") throw new NotFoundError("Chat", conversationId);
  if (!conversation.memberIds.includes(user.id)) throw new PermissionError("This chat is between other people.");
  return { kind: "direct", conversation };
}

function summarise(user: Practitioner, id: ID, kind: ConversationKind, title: string, subtitle: string, facilityId: ID, memberCount: number): ChatSummary {
  const last = chatMessages(id).filter((m) => m.recordStatus === "active" && m.category !== "system").at(-1);
  const lastText = last ? (last.category === "handover" ? "Shift handover" : last.category === "swap" ? "Shift swap request" : richTextToPlain(last.text)) : undefined; // the preview is one line, so no formatting tags
  return { id, kind, title, subtitle, facilityId, lastMessage: last ? { text: lastText ?? "", sent: last.sent } : undefined, unread: unreadIn(user, id), memberCount };
}

/** Groups first (department, heads, facility), then one-to-one chats, newest first. */
export function getConversations(scope?: FacilityScope): ChatSummary[] {
  const user = assertCan("messages", "view");
  const facilityIds = resolveScope(scope);
  const groups: ChatSummary[] = [];
  const order: Record<string, number> = { department: 0, heads: 1, facility: 2 };

  for (const facilityId of facilityIds) {
    const ids: ID[] = [
      ...activeOnly(listRecords("departments")).filter((d) => d.facilityId === facilityId).map((d) => groupId("department", d.id)),
      groupId("heads", facilityId),
      groupId("facility", facilityId),
    ];
    for (const id of ids) {
      if (!isInGroup(user, id)) continue;
      const kind = parseGroupId(id)!.kind;
      const members = groupMembers(id).length;
      const subtitle = kind === "department" ? "Department group" : kind === "heads" ? "Heads of departments" : "Everyone at this facility";
      groups.push(summarise(user, id, kind, groupTitle(id), subtitle, facilityId, members));
    }
  }
  groups.sort((a, b) => order[a.kind] - order[b.kind] || a.title.localeCompare(b.title));

  const direct = activeOnly(listRecords("conversations"))
    .filter((c) => c.memberIds.includes(user.id))
    .map((c) => {
      const other = findRecord("practitioners", c.memberIds.find((m) => m !== user.id)!);
      return summarise(user, c.id, "direct", other ? staffName(other) : "Former colleague", other ? personLabel(other) : "", c.facilityId, 2);
    })
    .sort((a, b) => (b.lastMessage?.sent ?? "").localeCompare(a.lastMessage?.sent ?? ""));

  return [...groups, ...direct];
}

function patientLabel(patient: Patient, facilityIds: ID[]) {
  const mrn = patient.mrns.find((m) => facilityIds.includes(m.facilityId))?.mrn ?? patient.mrns[0]?.mrn ?? "";
  return { id: patient.id, name: patientName(patient), mrn };
}

/** One rule for who sees a handover in full: they can open patients and notes, and this patient's record. */
function canReadHandoverNotes(user: Practitioner): boolean {
  return can(user, "patients", "view") && (can(user, "clinical-notes", "view") || can(user, "nursing-notes", "view"));
}

function canSeeHandoverAbout(user: Practitioner, patient: Patient): boolean {
  return canReadHandoverNotes(user) && canAccessPatient(user, patient);
}

/**
 * The first time someone sees a handover in full, log it as a read of that
 * patient's record. A read receipt per handover remembers it, so it is logged once.
 * Written quietly, so showing a page does not trigger another render.
 */
function logFirstFullView(user: Practitioner, message: Communication, patient: Patient): void {
  if (message.recordStatus !== "active" || message.senderId === user.id) return;
  const receipts = listRecords("readReceipts");
  if (receipts.some((r) => r.practitionerId === user.id && r.communicationId === message.id)) return;
  logAudit({ action: "read", resourceType: "Communication", resourceId: message.id, patientId: patient.id, facilityId: message.facilityId, summary: "Read a shift handover note about this patient" });
  const at = nowIso();
  const receipt: ReadReceipt = {
    id: newId("rr"), facilityId: message.facilityId, recordStatus: "active", createdBy: user.id, createdAt: at, updatedBy: user.id, updatedAt: at,
    practitionerId: user.id, communicationId: message.id, readAt: at,
  };
  writeCollection("readReceipts", [...receipts, receipt], true);
}

/** Oldest first. A handover about a patient the reader may not open comes back as { hidden: true }. */
export function getMessages(conversationId: ID): MessageView[] {
  const user = assertCan("messages", "view");
  openChat(user, conversationId);
  return chatMessages(conversationId)
    .filter((m) => m.recordStatus !== "archived")
    .map((m): MessageView => {
      const sender = m.senderId ? findRecord("practitioners", m.senderId) : undefined;
      const view: MessageView = {
        id: m.id,
        category: m.category,
        sent: m.sent,
        mine: m.senderId === user.id,
        removed: m.recordStatus === "entered-in-error",
        sender: sender ? { id: sender.id, name: staffName(sender), label: personLabel(sender) } : undefined,
        swapId: m.aboutSwapId,
      };
      if (view.removed) return view;
      view.text = m.text;
      if (m.handover) {
        const patient = m.subjectPatientId ? findRecord("patients", m.subjectPatientId) : undefined;
        // The free text of a handover with no patient can still name one, so the same notes rule applies:
        // people who cannot read clinical or nursing notes see the same hidden text as for a patient they cannot open.
        const hidden = m.subjectPatientId ? !patient || !canSeeHandoverAbout(user, patient) : !canReadHandoverNotes(user);
        if (hidden) view.handover = { hidden: true };
        else {
          view.handover = { note: m.handover, patient: patient ? patientLabel(patient, user.facilityIds) : undefined };
          if (patient) logFirstFullView(user, m, patient);
        }
      }
      return view;
    });
}

export function sendMessage(conversationId: ID, input: { text: string }): Communication {
  const user = assertCan("messages", "create");
  const { text } = messageSchema.parse(input);
  const { conversation } = openChat(user, conversationId);
  const facilityId = conversation?.facilityId ?? groupFacility(conversationId)!;
  return insertRecord("communications", { resourceType: "Communication", facilityId, category: "message", priority: "routine", conversationId, senderId: user.id, sent: nowIso(), text }, user.id, "comm");
}

/** People I can start a chat with: they can use messages and share a facility with me. */
export function chatColleagues(search = ""): { id: ID; name: string; label: string }[] {
  const user = assertCan("messages", "view");
  const words = search.trim().toLowerCase();
  return activeOnly(listRecords("practitioners"))
    .filter((p) => p.id !== user.id && p.employmentStatus === "active" && canMessage(p) && p.facilityIds.some((f) => user.facilityIds.includes(f)))
    .map((p) => ({ id: p.id, name: staffName(p), label: personLabel(p) }))
    .filter((p) => !words || `${p.name} ${p.label}`.toLowerCase().includes(words))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Opens the chat with a colleague. Starting it twice gives the same chat. */
export function startDirectChat(colleagueId: ID): Conversation {
  const user = assertCan("messages", "create");
  if (colleagueId === user.id) throw new RuleError("You cannot start a chat with yourself.");
  const other = findRecord("practitioners", colleagueId);
  if (!other || other.employmentStatus !== "active" || !canMessage(other)) throw new RuleError("That person cannot be messaged.");
  const shared = other.facilityIds.find((f) => user.facilityIds.includes(f));
  if (!shared) throw new RuleError("You can only message people who work at one of your facilities.");
  const existing = activeOnly(listRecords("conversations")).find((c) => c.memberIds.includes(user.id) && c.memberIds.includes(colleagueId));
  if (existing) return existing;
  return insertRecord("conversations", { facilityId: shared, kind: "direct", memberIds: [user.id, colleagueId] }, user.id, "conv");
}

/** Only the sender can remove a message. It stays on record, marked entered-in-error. */
export function removeMessage(id: ID): Communication {
  const user = assertCan("messages", "create");
  const message = findRecord("communications", id);
  if (!message || !CHAT_CATEGORIES.includes(message.category)) throw new NotFoundError("Message", id);
  if (message.senderId !== user.id) throw new PermissionError("You can only remove your own messages.");
  const removed = setRecordStatus("communications", id, "entered-in-error", user.id);
  // Removing a handover changes a note about a patient, so it is logged
  if (message.category === "handover" && message.subjectPatientId) {
    logAudit({ action: "status-change", resourceType: "Communication", resourceId: id, patientId: message.subjectPatientId, facilityId: message.facilityId, summary: "Removed a shift handover note" });
  }
  return removed;
}

/** Handovers are posted in department groups, by someone who can write clinical or nursing notes. */
export function canPostHandover(conversationId: ID): boolean {
  const user = requireUser();
  const noteWriter = can(user, "nursing-notes", "create") || can(user, "clinical-notes", "create");
  return noteWriter && parseGroupId(conversationId)?.kind === "department" && isInGroup(user, conversationId);
}

export function postHandover(conversationId: ID, input: HandoverInput): Communication {
  const user = assertCan("messages", "create");
  if (!canPostHandover(conversationId)) throw new RuleError("Shift handovers are posted in a department group you belong to.");
  const { patientId, ...note } = shiftHandoverSchema.parse(input);
  const patient = patientId ? findRecord("patients", patientId) : undefined;
  if (patientId && !patient) throw new NotFoundError("Patient", patientId);
  if (patient && !canAccessPatient(user, patient)) throw new PermissionError("You cannot open this patient's record, so you cannot hand them over.");
  const facilityId = groupFacility(conversationId)!;
  const record = insertRecord(
    "communications",
    { resourceType: "Communication", facilityId, category: "handover", priority: "routine", conversationId, senderId: user.id, sent: nowIso(), handover: note, subjectPatientId: patientId },
    user.id,
    "comm",
  );
  if (patient) logAudit({ action: "create", resourceType: "Communication", resourceId: record.id, patientId: patient.id, facilityId, summary: "Wrote a shift handover note about this patient" });
  return record;
}

/** Marks the chat as read now (this only tracks unread counts; handover audit logging happens in getMessages). */
export function markConversationRead(conversationId: ID): void {
  const user = assertCan("messages", "view");
  openChat(user, conversationId);
  const at = nowIso();
  const mine = myChatReceipt(user.id, conversationId);
  const facilityId = findRecord("conversations", conversationId)?.facilityId ?? groupFacility(conversationId);
  if (mine) updateRecord("readReceipts", mine.id, { readAt: at }, user.id);
  else if (facilityId) insertRecord("readReceipts", { facilityId, practitionerId: user.id, conversationId, readAt: at }, user.id, "rr");
}

/**
 * Unread chat messages across the chats I belong to. Same rule as the chat list:
 * groups follow the facility switcher, one-to-one chats are always counted.
 */
export function getUnreadMessageCount(scope?: FacilityScope): number {
  const user = assertCan("messages", "view");
  const facilityIds = resolveScope(scope);
  const groupIds = [
    ...activeOnly(listRecords("departments")).map((d) => groupId("department", d.id)),
    ...activeOnly(listRecords("facilities")).flatMap((f) => [groupId("heads", f.id), groupId("facility", f.id)]),
  ].filter((id) => facilityIds.includes(groupFacility(id) ?? "") && isInGroup(user, id));
  const directIds = activeOnly(listRecords("conversations")).filter((c) => c.memberIds.includes(user.id)).map((c) => c.id);
  return [...groupIds, ...directIds].reduce((sum, id) => sum + unreadIn(user, id), 0);
}

/**
 * Title for a chat opened from a link (?chat=) that is not in the current list,
 * for example a Lagos chat while the switcher shows Ilorin. Throws if I am not in it.
 */
export function getChatHeader(conversationId: ID): { title: string; subtitle: string } {
  const user = assertCan("messages", "view");
  const { kind, conversation } = openChat(user, conversationId);
  if (kind !== "direct") return { title: groupTitle(conversationId), subtitle: kind === "department" ? "Department group" : kind === "heads" ? "Heads of departments" : "Everyone at this facility" };
  const other = findRecord("practitioners", conversation!.memberIds.find((m) => m !== user.id)!);
  return { title: other ? staffName(other) : "Former colleague", subtitle: other ? personLabel(other) : "" };
}
