/**
 * Announcements: notices sent to the whole group, one facility or one department.
 * An urgent notice also reaches cleaners and porters, and has to be acknowledged.
 * Who has read or acknowledged a notice is kept as ReadReceipt records.
 */
import type { Audience, Communication, FacilityScope, ID, ISODateTime, Practitioner, ReadReceipt } from "@/lib/types";
import { can, personLabel } from "@/lib/permissions";
import { nowIso } from "@/lib/utils/time";
import { assertCan, resolveScope } from "./access";
import { NotFoundError, PermissionError, RuleError } from "./errors";
import { announcementSchema, type AnnouncementInput } from "./messaging-schemas";
import { announceTargets, audienceMembers } from "./messaging-groups";
import { activeOnly, findRecord, insertRecord, listRecords, updateRecord } from "./records";
import { requireUser } from "./session";
import { staffName } from "./staff";

export interface AnnouncementView {
  id: ID;
  title: string;
  text: string;
  urgent: boolean;
  sent: ISODateTime;
  sender: { name: string; label: string };
  audienceLabel: string;
  read: boolean;
  acknowledged: boolean;
  /** Urgent, aimed at me and not yet acknowledged. Overseers who were not sent the notice never need it. */
  needsAck: boolean;
  /** Only for the sender, group super admins and the facility admin of the target facility */
  counts?: { read: number; acknowledged: number; total: number };
}

const sameAudience = (a: Audience, b: Audience) => JSON.stringify(a) === JSON.stringify(b);

function facilityCity(facilityId: ID): string {
  return findRecord("facilities", facilityId)?.address.city ?? "";
}

function audienceLabel(a: Audience): string {
  if (a.scope === "group") return "All facilities";
  if (a.scope === "facility") return facilityCity(a.facilityId);
  return `${findRecord("departments", a.departmentId)?.name ?? "Department"}, ${facilityCity(a.facilityId)}`;
}

function allAnnouncements(): Communication[] {
  return activeOnly(listRecords("communications")).filter((c) => c.category === "announcement" && !!c.audience);
}

function receiptFor(userId: ID, communicationId: ID): ReadReceipt | undefined {
  return listRecords("readReceipts").find((r) => r.practitionerId === userId && r.communicationId === communicationId);
}

/** Is this person one of the people the notice was sent to? */
function isAimedAt(user: Practitioner, c: Communication): boolean {
  return c.senderId !== user.id && audienceMembers(c.audience!, { urgent: c.priority === "urgent" }).some((p) => p.id === user.id);
}

/** Sender, group super admins and the admin of the target facility may see who read and acknowledged. */
function seesCounts(user: Practitioner, c: Communication): boolean {
  if (c.senderId === user.id || user.role === "group-super-admin") return true;
  const a = c.audience!;
  return a.scope !== "group" && user.role === "facility-admin" && user.facilityIds.includes(a.facilityId);
}

/** Group super admins see every notice. A facility admin sees every notice aimed at their facility, even a department's. */
function canOversee(user: Practitioner, c: Communication): boolean {
  if (user.role === "group-super-admin") return true;
  return user.role === "facility-admin" && c.facilityId !== null && user.facilityIds.includes(c.facilityId);
}

function mayView(user: Practitioner, c: Communication): boolean {
  return c.senderId === user.id || canOversee(user, c) || isAimedAt(user, c);
}

function toView(user: Practitioner, c: Communication): AnnouncementView {
  const sender = c.senderId ? findRecord("practitioners", c.senderId) : undefined;
  const urgent = c.priority === "urgent";
  const mine = receiptFor(user.id, c.id);
  const view: AnnouncementView = {
    id: c.id,
    title: c.title ?? "",
    text: c.text ?? "",
    urgent,
    sent: c.sent,
    sender: sender ? { name: staffName(sender), label: personLabel(sender) } : { name: "Former colleague", label: "" },
    audienceLabel: audienceLabel(c.audience!),
    read: c.senderId === user.id || !!mine,
    // Your own notice never needs your acknowledgement
    acknowledged: c.senderId === user.id || !!mine?.acknowledgedAt,
    needsAck: urgent && isAimedAt(user, c) && !mine?.acknowledgedAt,
  };
  if (seesCounts(user, c)) {
    const people = audienceMembers(c.audience!, { urgent }).filter((p) => p.id !== c.senderId);
    const receipts = listRecords("readReceipts").filter((r) => r.communicationId === c.id);
    const readBy = new Set(receipts.map((r) => r.practitionerId));
    const ackedBy = new Set(receipts.filter((r) => r.acknowledgedAt).map((r) => r.practitionerId));
    view.counts = { read: people.filter((p) => readBy.has(p.id)).length, acknowledged: people.filter((p) => ackedBy.has(p.id)).length, total: people.length };
  }
  return view;
}

/** Notices aimed at me (or sent by me). Unacknowledged urgent first, then newest. */
export function getAnnouncements(scope?: FacilityScope): AnnouncementView[] {
  const user = assertCan("announcements", "view");
  const facilityIds = resolveScope(scope);
  return allAnnouncements()
    .filter((c) => c.facilityId === null || facilityIds.includes(c.facilityId))
    .filter((c) => mayView(user, c))
    .map((c) => toView(user, c))
    .sort((a, b) => Number(b.needsAck) - Number(a.needsAck) || b.sent.localeCompare(a.sent));
}

export function announceTargetsForMe(): { audience: Audience; label: string }[] {
  const user = requireUser();
  if (!can(user, "announcements", "view")) return [];
  return announceTargets(user).map((audience) => ({ audience, label: audienceLabel(audience) }));
}

export function canAnnounce(): boolean {
  return announceTargetsForMe().length > 0;
}

export function postAnnouncement(input: AnnouncementInput): Communication {
  const user = assertCan("announcements", "view");
  const { title, text, audience, urgent } = announcementSchema.parse(input);
  if (!announceTargets(user).some((t) => sameAudience(t, audience))) throw new PermissionError("You cannot send a notice to that audience.");
  const facilityId = audience.scope === "group" ? null : audience.facilityId;
  return insertRecord("communications", { resourceType: "Communication", facilityId, category: "announcement", priority: urgent ? "urgent" : "routine", audience, senderId: user.id, sent: nowIso(), title, text }, user.id, "comm");
}

/** Marks a notice as read. Does nothing if it is already read. */
export function markAnnouncementRead(id: ID): void {
  const user = assertCan("announcements", "view");
  const c = allAnnouncements().find((x) => x.id === id);
  if (!c) throw new NotFoundError("Announcement", id);
  if (!mayView(user, c)) throw new PermissionError("This notice was not sent to you.");
  if (c.senderId === user.id || receiptFor(user.id, id)) return;
  insertRecord("readReceipts", { facilityId: c.facilityId, practitionerId: user.id, communicationId: id, readAt: nowIso() }, user.id, "rr");
}

/** Urgent notices only. Acknowledging twice changes nothing. */
export function acknowledgeAnnouncement(id: ID): void {
  const user = requireUser();
  const c = allAnnouncements().find((x) => x.id === id);
  if (!c) throw new NotFoundError("Announcement", id);
  if (c.priority !== "urgent") throw new RuleError("Only urgent notices need to be acknowledged.");
  if (!isAimedAt(user, c)) throw new PermissionError("This notice was not sent to you.");
  const mine = receiptFor(user.id, id);
  if (mine?.acknowledgedAt) return;
  const at = nowIso();
  if (mine) updateRecord("readReceipts", mine.id, { acknowledgedAt: at }, user.id);
  else insertRecord("readReceipts", { facilityId: c.facilityId, practitionerId: user.id, communicationId: id, readAt: at, acknowledgedAt: at }, user.id, "rr");
}

/** My urgent notices I have not acknowledged yet, oldest first. Cleaners and porters use this too. */
export function getMyUrgentNotices(): AnnouncementView[] {
  const user = requireUser();
  return allAnnouncements()
    .filter((c) => c.priority === "urgent" && isAimedAt(user, c) && !receiptFor(user.id, c.id)?.acknowledgedAt)
    .sort((a, b) => a.sent.localeCompare(b.sent))
    .map((c) => toView(user, c));
}

/** Same rule as the list: group-wide notices always count, the others follow the facility switcher. */
export function getUnreadAnnouncementCount(scope?: FacilityScope): number {
  const user = requireUser();
  if (!can(user, "announcements", "view")) return 0;
  const facilityIds = resolveScope(scope);
  return allAnnouncements()
    .filter((c) => c.facilityId === null || facilityIds.includes(c.facilityId))
    .filter((c) => isAimedAt(user, c) && !receiptFor(user.id, c.id)).length;
}
