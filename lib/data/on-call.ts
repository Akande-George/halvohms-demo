/**
 * On-call: who covers each night (17:00 to 08:00) or a full 24 hours
 * (08:00 to 08:00) for a specialty at a facility.
 */
import type { FacilityScope, ID, OnCallSlot, Practitioner } from "@/lib/types";
import { REGULATOR_BY_ROLE } from "@/lib/permissions";
import { addDays, formatDate, lagosDate, lagosToIso, nowIso } from "@/lib/utils/time";
import { assertCan, assertFacilityAccess, requireFacility, resolveScope } from "./access";
import { logAudit } from "./audit";
import { NotFoundError, RuleError } from "./errors";
import { activeOnly, findRecord, insertRecord, listRecords, updateRecord } from "./records";
import { assertRosterable, enforceConflicts, personBlocks, type RosterConflict } from "./roster";
import { onCallSchema, type OnCallInput } from "./schemas";
import { staffName } from "./staff";
import { assertManages } from "./teams";

export const ON_CALL_COVER = {
  night: { label: "Night", start: "17:00", hours: "17:00 to 08:00" },
  "24h": { label: "24 hours", start: "08:00", hours: "08:00 to 08:00" },
} as const;

/** Only licensed clinicians (doctors, nurses, pharmacists, lab, imaging) go on call. */
export function canBeOnCall(p: Practitioner): boolean {
  return !!REGULATOR_BY_ROLE[p.role];
}

export function getOnCall(filter: { scope?: FacilityScope; from?: string; to?: string; at?: string } = {}): OnCallSlot[] {
  assertCan("roster", "view");
  const ids = resolveScope(filter.scope);
  return activeOnly(listRecords("onCallSlots"))
    .filter((s) => ids.includes(s.facilityId))
    .filter((s) => !filter.at || (s.start <= filter.at && filter.at < s.end))
    .filter((s) => (!filter.from || lagosDate(s.start) >= filter.from) && (!filter.to || lagosDate(s.start) <= filter.to))
    .sort((a, b) => a.start.localeCompare(b.start));
}

/** Who is on call right now, at the facilities in view. */
export function getOnCallNow(scope?: FacilityScope): OnCallSlot[] {
  return getOnCall({ scope, at: nowIso() });
}

/** What would be wrong with this on-call slot, before saving it. */
export function checkOnCall(input: { practitionerId: ID; date: string; cover: keyof typeof ON_CALL_COVER; specialty: string }, facilityId: ID): RosterConflict[] {
  const p = findRecord("practitioners", input.practitionerId);
  if (!p) return [];
  const out: RosterConflict[] = [];
  const add = (kind: RosterConflict["kind"], severity: RosterConflict["severity"], message: string) => out.push({ kind, severity, practitionerId: p.id, date: input.date, shiftIds: [], message });
  const name = staffName(p);
  const blocked = personBlocks(p, input.date);
  if (blocked) add(blocked.kind, "block", blocked.message);
  const start = lagosToIso(input.date, ON_CALL_COVER[input.cover].start);
  const end = lagosToIso(addDays(input.date, 1), "08:00");
  const slots = activeOnly(listRecords("onCallSlots"));
  if (slots.some((o) => o.practitionerId === p.id && o.start < end && start < o.end)) add("duplicate", "block", `${name} is already on call then.`);
  const shifts = activeOnly(listRecords("shifts")).filter((s) => s.practitionerId === p.id);
  if (shifts.some((s) => s.date === input.date && s.shiftType === "night")) add("on-call-clash", "warn", `${name} works the night shift on ${formatDate(input.date)}.`);
  if (shifts.some((s) => s.date === addDays(input.date, 1) && s.shiftType === "morning")) add("no-rest", "warn", `${name} works the morning shift after this night on call.`);
  // Two people covering the same specialty the same night is usually a mistake
  const other = slots.find((o) => o.facilityId === facilityId && o.practitionerId !== p.id && o.specialty.toLowerCase() === input.specialty.trim().toLowerCase() && o.start < end && start < o.end);
  if (other) {
    const otherP = findRecord("practitioners", other.practitionerId);
    add("double-booked", "warn", `${otherP ? staffName(otherP) : "Someone"} is already on call for ${other.specialty} that night.`);
  }
  return out;
}

export function addOnCall(input: OnCallInput, facilityId?: ID): OnCallSlot {
  const user = assertCan("roster", "create");
  const data = onCallSchema.parse(input);
  const facility = requireFacility(facilityId);
  assertFacilityAccess(user, facility, "That facility");
  const p = assertRosterable(findRecord("practitioners", data.practitionerId), facility);
  assertManages(user, p, "roster");
  if (!canBeOnCall(p)) throw new RuleError("Only licensed clinical staff can be put on call.");
  if (data.date < lagosDate()) throw new RuleError("On-call for past days cannot change.");
  const conflicts = checkOnCall(data, facility);
  enforceConflicts(conflicts, data.overrideReason);
  const slot = insertRecord(
    "onCallSlots",
    {
      facilityId: facility,
      practitionerId: p.id,
      specialty: data.specialty,
      start: lagosToIso(data.date, ON_CALL_COVER[data.cover].start),
      end: lagosToIso(addDays(data.date, 1), "08:00"),
      overrideReason: conflicts.length ? data.overrideReason : undefined,
    },
    user.id,
    "onc",
  );
  logAudit({ action: "create", resourceType: "OnCallSlot", resourceId: slot.id, facilityId: facility, reason: slot.overrideReason, summary: `${staffName(p)} on call for ${data.specialty}, ${formatDate(data.date)} (${ON_CALL_COVER[data.cover].hours})` });
  return slot;
}

/** Take someone off call. Archived, not deleted. Cover already started stays. */
export function removeOnCall(id: ID): OnCallSlot {
  const user = assertCan("roster", "update");
  const slot = findRecord("onCallSlots", id);
  if (!slot || slot.recordStatus !== "active") throw new NotFoundError("On-call slot", id);
  assertFacilityAccess(user, slot.facilityId, "That on-call slot");
  if (slot.start <= nowIso()) throw new RuleError("This on-call cover has already started.");
  assertManages(user, findRecord("practitioners", slot.practitionerId), "roster");
  const updated = updateRecord("onCallSlots", id, { recordStatus: "archived" }, user.id);
  logAudit({ action: "status-change", resourceType: "OnCallSlot", resourceId: id, facilityId: slot.facilityId, summary: `On-call for ${slot.specialty} on ${formatDate(lagosDate(slot.start))} removed` });
  return updated;
}
