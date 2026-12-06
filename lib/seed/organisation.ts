/**
 * The group and its facility hierarchy, named after the visitor's hospital:
 * <Hospital name>
 *   └ <Hospital name>, Ilorin (main hospital)
 *       ├ <Hospital name>, Lekki (sub hospital, Lagos)
 *       └ <Hospital name> Primary Care, Offa (clinic)
 * Each facility has departments; wards have rooms; rooms have beds.
 */
import type { Department, Facility, ID, Kobo, Ward, WardType } from "@/lib/types";
import { nairaToKobo } from "@/lib/utils/money";
import { nextId, stamp, type SeedContext } from "./context";
import { emailDomain, facilityNames } from "./profile";

export const ORG_ID = "org-main";
export const FAC = { ILR: "fac-ilr", LAG: "fac-lag", OFA: "fac-ofa" } as const;

/** Department id helper: dep("fac-ilr", "gopd") → "dep-ilr-gopd" */
export function dep(facilityId: ID, code: string): ID {
  return `dep-${facilityId.replace("fac-", "")}-${code}`;
}

const DEPARTMENTS: Record<ID, [code: string, name: string, kind: Department["kind"]][]> = {
  [FAC.ILR]: [
    ["gopd", "General outpatient", "clinical"],
    ["med", "Internal medicine", "clinical"],
    ["surg", "Surgery", "clinical"],
    ["obg", "Obstetrics and gynaecology", "clinical"],
    ["paed", "Paediatrics", "clinical"],
    ["emer", "Emergency", "clinical"],
    ["lab", "Laboratory", "diagnostic"],
    ["rad", "Radiology", "diagnostic"],
    ["pharm", "Pharmacy", "support"],
    ["theatre", "Theatre", "clinical"],
    ["nursing", "Nursing services", "support"],
    ["admin", "Administration", "administrative"],
    ["finance", "Finance and billing", "administrative"],
    ["stores", "Stores", "support"],
    ["hr", "Human resources", "administrative"],
  ],
  [FAC.LAG]: [
    ["gopd", "General outpatient", "clinical"],
    ["med", "Internal medicine", "clinical"],
    ["obg", "Obstetrics and gynaecology", "clinical"],
    ["paed", "Paediatrics", "clinical"],
    ["emer", "Emergency", "clinical"],
    ["lab", "Laboratory", "diagnostic"],
    ["rad", "Radiology", "diagnostic"],
    ["pharm", "Pharmacy", "support"],
    ["theatre", "Theatre", "clinical"],
    ["admin", "Administration", "administrative"],
    ["finance", "Finance and billing", "administrative"],
    ["stores", "Stores", "support"],
  ],
  [FAC.OFA]: [
    ["gopd", "General outpatient", "clinical"],
    ["mch", "Maternal and child health", "clinical"],
    ["lab", "Laboratory", "diagnostic"],
    ["pharm", "Pharmacy", "support"],
    ["admin", "Administration", "administrative"],
  ],
};

interface WardPlan {
  code: string;
  name: string;
  department: string;
  type: WardType;
  gender: Ward["gender"];
  rooms: number;
  bedsPerRoom: number;
  dailyNaira: number;
}

const WARDS: Record<ID, WardPlan[]> = {
  [FAC.ILR]: [
    { code: "mmw", name: "Male medical ward", department: "med", type: "general", gender: "male", rooms: 2, bedsPerRoom: 4, dailyNaira: 15000 },
    { code: "fmw", name: "Female medical ward", department: "med", type: "general", gender: "female", rooms: 2, bedsPerRoom: 4, dailyNaira: 15000 },
    { code: "sw", name: "Surgical ward", department: "surg", type: "surgical", gender: "mixed", rooms: 2, bedsPerRoom: 4, dailyNaira: 18000 },
    { code: "mat", name: "Maternity ward", department: "obg", type: "maternity", gender: "female", rooms: 2, bedsPerRoom: 3, dailyNaira: 20000 },
    { code: "paed", name: "Children's ward", department: "paed", type: "paediatric", gender: "mixed", rooms: 1, bedsPerRoom: 6, dailyNaira: 12000 },
    { code: "icu", name: "Intensive care unit", department: "med", type: "icu", gender: "mixed", rooms: 1, bedsPerRoom: 3, dailyNaira: 120000 },
    { code: "pvt", name: "Private suites", department: "med", type: "private", gender: "mixed", rooms: 4, bedsPerRoom: 1, dailyNaira: 45000 },
  ],
  [FAC.LAG]: [
    { code: "gw", name: "General ward", department: "med", type: "general", gender: "mixed", rooms: 2, bedsPerRoom: 4, dailyNaira: 20000 },
    { code: "mat", name: "Maternity ward", department: "obg", type: "maternity", gender: "female", rooms: 1, bedsPerRoom: 4, dailyNaira: 25000 },
    { code: "pvt", name: "Private suites", department: "med", type: "private", gender: "mixed", rooms: 3, bedsPerRoom: 1, dailyNaira: 60000 },
  ],
  [FAC.OFA]: [
    { code: "obs", name: "Observation room", department: "gopd", type: "general", gender: "mixed", rooms: 1, bedsPerRoom: 4, dailyNaira: 8000 },
  ],
};

/** Ward id helper: ward("fac-ilr", "fmw") → "ward-ilr-fmw" */
export function wardId(facilityId: ID, code: string): ID {
  return `ward-${facilityId.replace("fac-", "")}-${code}`;
}

export function seedOrganisation(ctx: SeedContext): void {
  const at = new Date(Date.UTC(2019, 0, 15)).toISOString();
  const { profile } = ctx;
  const names = facilityNames(profile);

  ctx.db.organisations.push({
    id: ORG_ID,
    resourceType: "Organization",
    ...stamp(null, at),
    name: profile.name,
    shortName: profile.name,
    code: profile.code,
    address: { line: "12 Ahmadu Bello Way, GRA", city: "Ilorin", lga: "Ilorin West", state: "Kwara", country: "NG" },
    phone: "+2348031100200",
    email: `info@${emailDomain(profile)}`,
  });

  const facility = (
    id: ID,
    parent: ID | null,
    data: Pick<Facility, "code" | "nhfrId" | "name" | "type" | "level" | "address" | "phone">,
  ): Facility => ({
    id,
    resourceType: "Location",
    ...stamp(id, at),
    organisationId: ORG_ID,
    parentFacilityId: parent,
    active: true,
    ...data,
  });

  // NHFR ids below are invented for the demo
  ctx.db.facilities.push(
    facility(FAC.ILR, null, {
      code: `${profile.code}-ILR`,
      nhfrId: "23/12/1/2/2/0147",
      name: names.main,
      type: "main-hospital",
      level: "secondary",
      address: { line: "12 Ahmadu Bello Way, GRA", city: "Ilorin", lga: "Ilorin West", state: "Kwara", country: "NG" },
      phone: "+2348031100201",
    }),
    facility(FAC.LAG, FAC.ILR, {
      code: `${profile.code}-LAG`,
      nhfrId: "24/05/1/2/2/0388",
      name: names.branch,
      type: "sub-hospital",
      level: "secondary",
      address: { line: "Plot 5, Admiralty Way, Lekki Phase 1", city: "Lagos", lga: "Eti-Osa", state: "Lagos", country: "NG" },
      phone: "+2348091100300",
    }),
    facility(FAC.OFA, FAC.ILR, {
      code: `${profile.code}-OFA`,
      nhfrId: "23/09/1/2/1/0062",
      name: names.clinic,
      type: "clinic",
      level: "primary",
      address: { line: "24 Ojomu Road", city: "Offa", lga: "Offa", state: "Kwara", country: "NG" },
      phone: "+2348061100400",
    }),
  );

  for (const [facilityId, departments] of Object.entries(DEPARTMENTS)) {
    for (const [code, name, kind] of departments) {
      ctx.db.departments.push({ id: dep(facilityId, code), ...stamp(facilityId, at), name, code: code.toUpperCase(), kind });
    }
  }

  for (const [facilityId, wards] of Object.entries(WARDS)) {
    for (const plan of wards) {
      const id = wardId(facilityId, plan.code);
      const dailyRateKobo: Kobo = nairaToKobo(plan.dailyNaira);
      ctx.db.wards.push({
        id,
        ...stamp(facilityId, at),
        departmentId: dep(facilityId, plan.department),
        name: plan.name,
        type: plan.type,
        gender: plan.gender,
        dailyRateKobo,
      });
      for (let r = 1; r <= plan.rooms; r++) {
        const roomId = nextId(ctx, "room");
        ctx.db.rooms.push({
          id: roomId,
          ...stamp(facilityId, at),
          wardId: id,
          name: plan.type === "private" ? `Suite ${r}` : `Bay ${String.fromCharCode(64 + r)}`,
        });
        for (let b = 1; b <= plan.bedsPerRoom; b++) {
          ctx.db.beds.push({
            id: nextId(ctx, "bed"),
            ...stamp(facilityId, at),
            wardId: id,
            roomId,
            label: plan.bedsPerRoom === 1 ? `${plan.code.toUpperCase()}-S${r}` : `${plan.code.toUpperCase()}-${String.fromCharCode(64 + r)}${b}`,
            bedStatus: "available",
            patientId: null,
            encounterId: null,
          });
        }
      }
    }
  }
}
