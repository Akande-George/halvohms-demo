/**
 * The group, its facilities (which can nest), departments, wards, rooms and beds.
 */
import type { Bed, BedStatus, Department, Facility, FacilityScope, ID, Organisation, Room, Ward } from "@/lib/types";
import { pad } from "@/lib/utils/ids";
import { STANDARD_DEPARTMENTS } from "@/lib/codes/departments";
import { assertCan, assertFacilityAccess, resolveScope } from "./access";
import { logAudit } from "./audit";
import { NotFoundError, RuleError } from "./errors";
import { activeOnly, findRecord, insertRecord, listRecords, updateRecord } from "./records";
import { createFacilitySchema, createWardSchema, facilityDetailsSchema, type CreateFacilityInput, type CreateWardInput, type FacilityDetailsInput } from "./schemas";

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
  if (listRecords("facilities").some((f) => f.code === data.code)) throw new RuleError(`Facility code ${data.code} is already used.`);
  // A group has one main hospital at the top; everything else sits under a hospital
  const parent = data.parentFacilityId ? getFacility(data.parentFacilityId) : null;
  if (data.type === "main-hospital" && parent) throw new RuleError("A main hospital sits at the top of the group, so it has no parent.");
  if (data.type !== "main-hospital" && !parent) throw new RuleError("Choose the hospital this facility belongs to.");
  if (parent && parent.type !== "main-hospital" && parent.type !== "sub-hospital") throw new RuleError(`${parent.name} is a ${parent.type.replace("-", " ")}, so nothing can sit under it. Choose a hospital.`);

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
  // Start with the parent's prices (not its bed charges, which belong to its wards) so billing works on day one
  const priceSource = parent?.id ?? null;
  const copied = priceSource ? activeOnly(listRecords("priceList")).filter((p) => p.facilityId === priceSource && p.category !== "bed") : [];
  for (const item of copied) insertRecord("priceList", { facilityId: facility.id, code: item.code, name: item.name, category: item.category, priceKobo: item.priceKobo }, user.id, "price");
  logAudit({ action: "create", resourceType: "Location", resourceId: facility.id, facilityId: facility.id, summary: `Created facility ${data.name}${parent ? ` under ${parent.name}` : ""} with ${data.departments.length} departments and ${copied.length} prices` });
  return getFacility(facility.id);
}

/** Edit a facility's name, registry ID and phone. Facility admins only edit their own. */
export function updateFacility(id: ID, input: FacilityDetailsInput): Facility {
  const user = assertCan("facilities", "update");
  assertFacilityAccess(user, getFacility(id).id, "That facility");
  const data = facilityDetailsSchema.parse(input);
  const updated = updateRecord("facilities", id, data, user.id);
  logAudit({ action: "update", resourceType: "Location", resourceId: id, facilityId: id, summary: `Updated facility ${updated.name}` });
  return updated;
}

export function createDepartment(facilityId: ID, name: string, code: string, kind: Department["kind"]): Department {
  const user = assertCan("facilities", "update");
  assertFacilityAccess(user, facilityId, "That facility");
  if (getDepartments(facilityId).some((d) => d.code === code.toUpperCase())) throw new RuleError(`${name} already exists at this facility.`);
  return insertRecord("departments", { id: `dep-${facilityId.replace(/^fac-/, "")}-${code.toLowerCase()}`, facilityId, name, code: code.toUpperCase(), kind }, user.id, "dep");
}

/** Add one of the standard departments to an existing facility. */
export function addDepartment(facilityId: ID, code: string): Department {
  const choice = STANDARD_DEPARTMENTS.find((d) => d.code === code);
  if (!choice) throw new RuleError("Choose a department from the list.");
  const dept = createDepartment(facilityId, choice.name, choice.code, choice.kind);
  logAudit({ action: "create", resourceType: "Organization", resourceId: dept.id, facilityId, summary: `Added the ${choice.name} department to ${getFacility(facilityId).name}` });
  return dept;
}

/** Add a ward with its rooms and beds, plus a price-list entry for the daily bed charge. */
export function createWard(input: CreateWardInput): Ward {
  const user = assertCan("facilities", "update");
  const data = createWardSchema.parse(input);
  assertFacilityAccess(user, data.facilityId, "That facility");
  if (!getDepartments(data.facilityId).some((d) => d.id === data.departmentId)) throw new RuleError("Choose a department at this facility.");
  if (getWards(data.facilityId).some((w) => w.name.toLowerCase() === data.name.toLowerCase())) throw new RuleError(`There is already a ward called ${data.name} here.`);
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
