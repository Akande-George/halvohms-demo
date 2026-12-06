/**
 * The group, its facilities (which can nest), departments, wards, rooms and beds.
 */
import type { Bed, BedStatus, Department, Facility, FacilityScope, ID, Organisation, Room, Ward } from "@/lib/types";
import { pad } from "@/lib/utils/ids";
import { assertCan, resolveScope } from "./access";
import { logAudit } from "./audit";
import { NotFoundError, RuleError } from "./errors";
import { activeOnly, findRecord, insertRecord, listRecords, updateRecord } from "./records";
import { createFacilitySchema, createWardSchema, type CreateFacilityInput, type CreateWardInput } from "./schemas";

export function getOrganisation(): Organisation {
  return listRecords("organisations")[0];
}

/** Every active facility in the group (for referral targets and the facility tree). */
export function getAllFacilities(): Facility[] {
  return activeOnly(listRecords("facilities"));
}

/** Facilities the signed-in user may work in. Feeds the facility switcher. */
export function getMyFacilities(): Facility[] {
  const ids = resolveScope("all");
  return getAllFacilities().filter((f) => ids.includes(f.id));
}

export function getFacility(id: ID): Facility {
  const facility = findRecord("facilities", id);
  if (!facility) throw new NotFoundError("Facility", id);
  return facility;
}

export interface FacilityNode {
  facility: Facility;
  children: FacilityNode[];
}

/** The facilities as a tree: main hospital → sub hospitals → clinics. */
export function getFacilityTree(): FacilityNode[] {
  const all = getAllFacilities();
  const build = (parentId: ID | null): FacilityNode[] =>
    all
      .filter((f) => f.parentFacilityId === parentId)
      .map((facility) => ({ facility, children: build(facility.id) }));
  return build(null);
}

export function getDepartments(facilityId: ID): Department[] {
  return activeOnly(listRecords("departments")).filter((d) => d.facilityId === facilityId);
}

export function getWards(scope?: FacilityScope): Ward[] {
  const ids = resolveScope(scope);
  return activeOnly(listRecords("wards")).filter((w) => ids.includes(w.facilityId));
}

export function getRooms(wardId: ID): Room[] {
  return activeOnly(listRecords("rooms")).filter((r) => r.wardId === wardId);
}

export function getBeds(filter: { scope?: FacilityScope; wardId?: ID; status?: BedStatus } = {}): Bed[] {
  const ids = resolveScope(filter.scope);
  return activeOnly(listRecords("beds"))
    .filter((b) => ids.includes(b.facilityId))
    .filter((b) => !filter.wardId || b.wardId === filter.wardId)
    .filter((b) => !filter.status || b.bedStatus === filter.status);
}

/** Group admins add a new facility, e.g. a sub hospital under the main hospital. */
export function createFacility(input: CreateFacilityInput): Facility {
  const user = assertCan("facilities", "create");
  const data = createFacilitySchema.parse(input);
  if (getAllFacilities().some((f) => f.code === data.code)) throw new RuleError(`Facility code ${data.code} is already used.`);
  if (data.parentFacilityId) getFacility(data.parentFacilityId);

  const facility = insertRecord(
    "facilities",
    {
      resourceType: "Location",
      facilityId: null,
      organisationId: getOrganisation().id,
      parentFacilityId: data.parentFacilityId,
      code: data.code,
      nhfrId: data.nhfrId,
      name: data.name,
      type: data.type,
      level: data.level,
      address: { line: data.addressLine, city: data.city, lga: data.lga, state: data.state, country: "NG" },
      phone: data.phone,
      active: true,
    },
    user.id,
    "fac",
  );
  // A facility owns itself
  updateRecord("facilities", facility.id, { facilityId: facility.id }, user.id);

  for (const dept of data.departments) createDepartment(facility.id, dept.name, dept.code, dept.kind);
  logAudit({ action: "create", resourceType: "Location", resourceId: facility.id, facilityId: facility.id, summary: `Created facility ${data.name}` });
  return getFacility(facility.id);
}

export function updateFacility(id: ID, patch: Partial<Pick<Facility, "name" | "nhfrId" | "phone" | "address" | "level" | "active">>): Facility {
  const user = assertCan("facilities", "update");
  const updated = updateRecord("facilities", id, patch, user.id);
  logAudit({ action: "update", resourceType: "Location", resourceId: id, facilityId: id, summary: `Updated facility ${updated.name}` });
  return updated;
}

export function createDepartment(facilityId: ID, name: string, code: string, kind: Department["kind"]): Department {
  const user = assertCan("facilities", "update");
  return insertRecord("departments", { id: `dep-${facilityId.replace(/^fac-/, "")}-${code.toLowerCase()}`, facilityId, name, code: code.toUpperCase(), kind }, user.id, "dep");
}

/** Add a ward with its rooms and beds, plus a price-list entry for the daily bed charge. */
export function createWard(input: CreateWardInput): Ward {
  const user = assertCan("facilities", "update");
  const data = createWardSchema.parse(input);
  const ward = insertRecord(
    "wards",
    { facilityId: data.facilityId, departmentId: data.departmentId, name: data.name, type: data.type, gender: data.gender, dailyRateKobo: data.dailyRateKobo },
    user.id,
    "ward",
  );
  const initials = data.name.replace(/[^A-Za-z ]/g, "").split(" ").filter(Boolean).map((w) => w[0].toUpperCase()).join("").slice(0, 4);
  for (let r = 1; r <= data.rooms; r++) {
    const room = insertRecord("rooms", { facilityId: data.facilityId, wardId: ward.id, name: `Bay ${String.fromCharCode(64 + r)}` }, user.id, "room");
    for (let b = 1; b <= data.bedsPerRoom; b++) {
      insertRecord(
        "beds",
        { facilityId: data.facilityId, wardId: ward.id, roomId: room.id, label: `${initials}-${String.fromCharCode(64 + r)}${pad(b, 1)}`, bedStatus: "available", patientId: null, encounterId: null },
        user.id,
        "bed",
      );
    }
  }
  insertRecord("priceList", { facilityId: data.facilityId, code: `BED-${ward.id}`, name: `${data.name}, per day`, category: "bed", priceKobo: data.dailyRateKobo }, user.id, "price");
  logAudit({ action: "create", resourceType: "Location", resourceId: ward.id, facilityId: data.facilityId, summary: `Created ward ${data.name}` });
  return ward;
}

export function setBedStatus(bedId: ID, bedStatus: BedStatus): Bed {
  const user = assertCan("inpatient", "update");
  const bed = findRecord("beds", bedId);
  if (!bed) throw new NotFoundError("Bed", bedId);
  if (bed.bedStatus === "occupied" && bedStatus !== "occupied") throw new RuleError("Discharge or transfer the patient before changing this bed.");
  return updateRecord("beds", bedId, { bedStatus }, user.id);
}
