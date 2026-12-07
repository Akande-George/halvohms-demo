/**
 * Editing and archiving the facility setup: departments, wards, beds, price
 * list items and facilities themselves. Nothing is deleted; an archived entry
 * is hidden from new work and can be restored. Each action refuses when it
 * would strand a patient (an occupied bed, an open admission, booked visits).
 */
import { z } from "zod";
import type { ChargeCategory, Department, Facility, ID, PriceListItem, Ward } from "@/lib/types";
import { pad } from "@/lib/utils/ids";
import { formatNaira, nairaToKobo } from "@/lib/utils/money";
import { nowIso } from "@/lib/utils/time";
import { assertCan, assertFacilityAccess } from "./access";
import { logAudit } from "./audit";
import { NotFoundError, RuleError } from "./errors";
import { getFacility } from "./facilities";
import { activeOnly, findRecord, insertRecord, listRecords, setRecordStatus, updateRecord } from "./records";
import { getSession, setActiveFacility } from "./session";

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

// ─── Departments ────────────────────────────────────────────────────────

const deptNameSchema = z.string().trim().min(2, "Give the department a name").max(80, "That name is too long");

export function renameDepartment(id: ID, name: string): Department {
  const user = assertCan("facilities", "update");
  const dept = findRecord("departments", id);
  if (!dept) throw new NotFoundError("Department", id);
  assertFacilityAccess(user, dept.facilityId, "That department");
  const clean = deptNameSchema.parse(name);
  if (activeOnly(listRecords("departments")).some((d) => d.id !== id && d.facilityId === dept.facilityId && d.name.toLowerCase() === clean.toLowerCase())) throw new RuleError(`${clean} already exists at this facility.`);
  const saved = updateRecord("departments", id, { name: clean }, user.id);
  logAudit({ action: "update", resourceType: "Organization", resourceId: id, facilityId: dept.facilityId, summary: `Renamed department ${dept.name} to ${clean}` });
  return saved;
}

export function setDepartmentArchived(id: ID, archived: boolean): Department {
  const user = assertCan("facilities", "update");
  const dept = findRecord("departments", id);
  if (!dept) throw new NotFoundError("Department", id);
  assertFacilityAccess(user, dept.facilityId, "That department");
  if (archived) {
    const wards = activeOnly(listRecords("wards")).filter((w) => w.departmentId === id).length;
    if (wards) throw new RuleError(`Archive or move its ${plural(wards, "ward")} first.`);
    const now = nowIso();
    const booked = listRecords("appointments").filter((a) => a.departmentId === id && a.appointmentStatus === "booked" && a.start >= now).length;
    if (booked) throw new RuleError(`${plural(booked, "appointment")} still booked in this department. Move or cancel them first.`);
  }
  const saved = setRecordStatus("departments", id, archived ? "archived" : "active", user.id);
  logAudit({ action: "update", resourceType: "Organization", resourceId: id, facilityId: dept.facilityId, summary: `${archived ? "Archived" : "Restored"} the ${dept.name} department` });
  return saved;
}

// ─── Wards and beds ─────────────────────────────────────────────────────

export const wardDetailsSchema = z.object({
  name: z.string().trim().min(2, "Give the ward a name").max(80),
  type: z.enum(["general", "maternity", "paediatric", "surgical", "icu", "private"]),
  gender: z.enum(["male", "female", "mixed"]),
  dailyRateNaira: z.coerce.number({ message: "Enter the daily charge in naira" }).min(0, "Cannot be negative").max(1_000_000),
});
export type WardDetailsInput = z.input<typeof wardDetailsSchema>;

function loadWard(id: ID) {
  const user = assertCan("facilities", "update");
  const ward = findRecord("wards", id);
  if (!ward) throw new NotFoundError("Ward", id);
  assertFacilityAccess(user, ward.facilityId, "That ward");
  return { user, ward };
}

/** Change a ward's name, type, who it takes and its daily charge (the bed price follows). */
export function updateWard(id: ID, input: WardDetailsInput): Ward {
  const { user, ward } = loadWard(id);
  const data = wardDetailsSchema.parse(input);
  if (activeOnly(listRecords("wards")).some((w) => w.id !== id && w.facilityId === ward.facilityId && w.name.toLowerCase() === data.name.toLowerCase())) throw new RuleError(`There is already a ward called ${data.name} here.`);
  // A single-sex ward cannot change while a patient of the other sex is in it
  if (data.gender !== "mixed" && data.gender !== ward.gender) {
    const wrong = activeOnly(listRecords("beds")).filter((b) => b.wardId === id && b.patientId).some((b) => findRecord("patients", b.patientId!)?.gender !== data.gender);
    if (wrong) throw new RuleError(`A patient in this ward is not ${data.gender}. Move them before changing the ward.`);
  }
  const dailyRateKobo = nairaToKobo(data.dailyRateNaira);
  const saved = updateRecord("wards", id, { name: data.name, type: data.type, gender: data.gender, dailyRateKobo }, user.id);
  const price = activeOnly(listRecords("priceList")).find((p) => p.facilityId === ward.facilityId && p.code === `BED-${id}`);
  if (price) updateRecord("priceList", price.id, { name: `${data.name}, per day`, priceKobo: dailyRateKobo }, user.id);
  logAudit({ action: "update", resourceType: "Location", resourceId: id, facilityId: ward.facilityId, summary: `Edited ward ${saved.name} (${formatNaira(dailyRateKobo)} a day)` });
  return saved;
}

/** Close a ward (all its beds go with it) or open it again. */
export function setWardArchived(id: ID, archived: boolean): Ward {
  const { user, ward } = loadWard(id);
  const beds = listRecords("beds").filter((b) => b.wardId === id);
  if (archived) {
    const busy = beds.filter((b) => b.recordStatus === "active" && (b.bedStatus === "occupied" || b.bedStatus === "reserved")).length;
    if (busy) throw new RuleError(`${plural(busy, "bed")} in this ward ${busy === 1 ? "is" : "are"} occupied or reserved. Move the patients first.`);
  } else {
    const dept = findRecord("departments", ward.departmentId);
    if (dept?.recordStatus !== "active") throw new RuleError("Restore the ward's department first.");
  }
  const status = archived ? "archived" : "active";
  // Closing a ward closes all its beds; reopening brings them all back as free beds
  for (const bed of beds) {
    if (archived && bed.recordStatus === "active") setRecordStatus("beds", bed.id, "archived", user.id);
    if (!archived && bed.recordStatus === "archived") updateRecord("beds", bed.id, { recordStatus: "active", bedStatus: "available" }, user.id);
  }
  const price = listRecords("priceList").find((p) => p.facilityId === ward.facilityId && p.code === `BED-${id}`);
  if (price) setRecordStatus("priceList", price.id, status, user.id);
  const saved = setRecordStatus("wards", id, status, user.id);
  logAudit({ action: "update", resourceType: "Location", resourceId: id, facilityId: ward.facilityId, summary: `${archived ? "Closed" : "Reopened"} ward ${ward.name}` });
  return saved;
}

/** Add one bed to a ward room (the last room if none is given). */
export function addBed(wardId: ID, roomId?: ID) {
  const { user, ward } = loadWard(wardId);
  if (ward.recordStatus !== "active") throw new RuleError("Reopen the ward first.");
  const rooms = activeOnly(listRecords("rooms")).filter((r) => r.wardId === wardId);
  const room = roomId ? rooms.find((r) => r.id === roomId) : rooms[rooms.length - 1];
  if (!room) throw new RuleError("This ward has no room to put a bed in.");
  const inRoom = listRecords("beds").filter((b) => b.roomId === room.id);
  if (inRoom.filter((b) => b.recordStatus === "active").length >= 12) throw new RuleError("A room takes at most 12 beds.");
  // Next label after the room's existing beds, e.g. MW-A4
  const prefix = inRoom[0]?.label.replace(/\d+$/, "") ?? `${ward.name.slice(0, 2).toUpperCase()}-${room.name.slice(-1)}`;
  const label = `${prefix}${pad(inRoom.length + 1, 1)}`;
  const bed = insertRecord("beds", { facilityId: ward.facilityId, wardId, roomId: room.id, label, bedStatus: "available", patientId: null, encounterId: null }, user.id, "bed");
  logAudit({ action: "create", resourceType: "Location", resourceId: bed.id, facilityId: ward.facilityId, summary: `Added bed ${label} to ${ward.name}` });
  return bed;
}

/** Take a bed out of use for good (or bring it back). */
export function setBedArchived(bedId: ID, archived: boolean) {
  const user = assertCan("facilities", "update");
  const bed = findRecord("beds", bedId);
  if (!bed) throw new NotFoundError("Bed", bedId);
  assertFacilityAccess(user, bed.facilityId, "That bed");
  if (archived && (bed.bedStatus === "occupied" || bed.bedStatus === "reserved")) throw new RuleError("Move the patient out of this bed first.");
  if (!archived && findRecord("wards", bed.wardId)?.recordStatus !== "active") throw new RuleError("Reopen the ward first.");
  const saved = archived ? setRecordStatus("beds", bedId, "archived", user.id) : updateRecord("beds", bedId, { recordStatus: "active", bedStatus: "available" }, user.id);
  logAudit({ action: "update", resourceType: "Location", resourceId: bedId, facilityId: bed.facilityId, summary: `${archived ? "Removed" : "Brought back"} bed ${bed.label}` });
  return saved;
}

// ─── Price list items ───────────────────────────────────────────────────

/** Categories a facility can add by hand. Drugs, lab tests and beds come from their own lists. */
export const MANUAL_PRICE_CATEGORIES: ChargeCategory[] = ["consultation", "procedure", "imaging", "registration", "consumable", "other"];

export const priceItemSchema = z.object({
  name: z.string().trim().min(3, "Give the item a name").max(100),
  category: z.enum(MANUAL_PRICE_CATEGORIES as [ChargeCategory, ...ChargeCategory[]], { message: "Choose a category" }),
  naira: z.coerce.number({ message: "Enter a price in naira" }).min(0, "Cannot be negative").max(50_000_000),
});
export type PriceItemInput = z.input<typeof priceItemSchema>;

/** Add a service or charge to one facility's price list. */
export function addPriceItem(facilityId: ID, input: PriceItemInput): PriceListItem {
  const user = assertCan("price-list", "update");
  assertFacilityAccess(user, facilityId, "That price list");
  const data = priceItemSchema.parse(input);
  const here = listRecords("priceList").filter((p) => p.facilityId === facilityId);
  if (here.some((p) => p.recordStatus === "active" && p.name.toLowerCase() === data.name.toLowerCase())) throw new RuleError(`${data.name} is already on this price list.`);
  const code = `SVC-${pad(here.filter((p) => p.code.startsWith("SVC-")).length + 1, 3)}`;
  const item = insertRecord("priceList", { facilityId, code, name: data.name, category: data.category, priceKobo: nairaToKobo(data.naira) }, user.id, "price");
  logAudit({ action: "create", resourceType: "ChargeItemDefinition", resourceId: item.id, facilityId, summary: `Added ${item.name} at ${formatNaira(item.priceKobo)} to the price list` });
  return item;
}

/** Stop charging an item here (or start again). Bed charges follow their ward instead. */
export function setPriceItemArchived(id: ID, archived: boolean): PriceListItem {
  const user = assertCan("price-list", "update");
  const item = findRecord("priceList", id);
  if (!item) throw new NotFoundError("Price", id);
  assertFacilityAccess(user, item.facilityId, "That price");
  if (item.category === "bed") throw new RuleError("Bed charges follow their ward. Close or reopen the ward instead.");
  if (!archived && activeOnly(listRecords("priceList")).some((p) => p.facilityId === item.facilityId && p.code === item.code)) throw new RuleError("This item already has an active price here.");
  const saved = setRecordStatus("priceList", id, archived ? "archived" : "active", user.id);
  logAudit({ action: "update", resourceType: "ChargeItemDefinition", resourceId: id, facilityId: item.facilityId, summary: `${archived ? "Removed" : "Restored"} ${item.name} ${archived ? "from" : "on"} the price list` });
  return saved;
}

/** Archived prices at one facility, so they can be restored. */
export function getArchivedPrices(facilityId: ID): PriceListItem[] {
  const user = assertCan("price-list", "view");
  assertFacilityAccess(user, facilityId, "That price list");
  return listRecords("priceList").filter((p) => p.facilityId === facilityId && p.recordStatus === "archived" && p.category !== "bed");
}

// ─── Facilities ─────────────────────────────────────────────────────────

/** Close a facility (it leaves every list and switcher; its records stay) or open it again. Group admins only. */
export function setFacilityClosed(id: ID, closed: boolean): Facility {
  const user = assertCan("facilities", "create");
  const facility = getFacility(id);
  if (closed) {
    if (!facility.parentFacilityId) throw new RuleError("The main hospital cannot be closed.");
    const children = activeOnly(listRecords("facilities")).filter((f) => f.parentFacilityId === id).length;
    if (children) throw new RuleError(`Close or move its ${children} ${children === 1 ? "sub facility" : "sub facilities"} first.`);
    const open = listRecords("encounters").filter((e) => e.facilityId === id && e.recordStatus === "active" && e.encounterStatus !== "finished" && e.encounterStatus !== "cancelled").length;
    if (open) throw new RuleError(`${open} ${open === 1 ? "visit or admission is" : "visits or admissions are"} still open here. Finish them first.`);
    const stranded = activeOnly(listRecords("practitioners")).filter((p) => p.facilityIds.length === 1 && p.facilityIds[0] === id).length;
    if (stranded) throw new RuleError(`${plural(stranded, "staff member")} work only here. Assign them to another facility first.`);
  }
  const saved = updateRecord("facilities", id, { recordStatus: closed ? "archived" : "active", active: !closed }, user.id);
  if (closed && getSession()?.activeFacility === id) setActiveFacility("all");
  logAudit({ action: "update", resourceType: "Location", resourceId: id, facilityId: id, summary: `${closed ? "Closed" : "Reopened"} facility ${facility.name}` });
  return saved;
}

/** Closed facilities, so a group admin can reopen one. */
export function getClosedFacilities(): Facility[] {
  assertCan("facilities", "create");
  return listRecords("facilities").filter((f) => f.recordStatus === "archived");
}
