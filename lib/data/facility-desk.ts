/**
 * The facilities page for group and facility admins: every facility as a
 * tree (main hospital → sub hospitals → clinics) with what it holds.
 */
import type { Department, Facility, ID, Ward } from "@/lib/types";
import { can } from "@/lib/permissions";
import { assertCan, resolveScope } from "./access";
import { getHospitalProfile } from "./demo-setup";
import { getAllFacilities, getDepartments, getWards } from "./facilities";
import { activeOnly, listRecords } from "./records";

export { STANDARD_DEPARTMENTS, STARTER_DEPARTMENTS } from "@/lib/codes/departments";

export interface FacilityDeskRow {
  facility: Facility;
  /** 0 = top of the group, 1 = under it, and so on */
  depth: number;
  parentName?: string;
  departments: Department[];
  wards: { ward: Ward; beds: number; occupied: number }[];
  staff: number;
  patients: number;
  prices: number;
  canEdit: boolean;
  /** Archived departments and closed wards, so they can be restored */
  archived: { departments: Department[]; wards: Ward[] };
}

export interface FacilityDesk {
  can: { create: boolean };
  rows: FacilityDeskRow[];
  /** Closed facilities (group admins only), so they can be reopened */
  closed: Facility[];
  /** Hospitals a new facility can sit under */
  parents: Facility[];
}

export function getFacilityDesk(): FacilityDesk {
  const user = assertCan("facilities", "view");
  const mine = resolveScope("all");
  const all = getAllFacilities();
  const beds = activeOnly(listRecords("beds"));
  const staff = activeOnly(listRecords("practitioners")).filter((p) => p.employmentStatus !== "exited");
  const patients = activeOnly(listRecords("patients"));
  const prices = activeOnly(listRecords("priceList"));
  const canUpdate = can(user.role, "facilities", "update");

  // Walk the tree so children follow their parent
  const rows: FacilityDeskRow[] = [];
  const visit = (parentId: ID | null, depth: number) => {
    for (const facility of all.filter((f) => f.parentFacilityId === parentId).sort((a, b) => a.name.localeCompare(b.name))) {
      if (mine.includes(facility.id)) {
        rows.push({
          facility,
          depth,
          parentName: all.find((f) => f.id === facility.parentFacilityId)?.name,
          departments: getDepartments(facility.id),
          wards: getWards(facility.id).map((ward) => {
            const wardBeds = beds.filter((b) => b.wardId === ward.id);
            return { ward, beds: wardBeds.length, occupied: wardBeds.filter((b) => b.bedStatus === "occupied").length };
          }),
          staff: staff.filter((p) => p.role !== "group-super-admin" && p.facilityIds.includes(facility.id)).length,
          patients: patients.filter((p) => p.mrns.some((m) => m.facilityId === facility.id)).length,
          prices: prices.filter((p) => p.facilityId === facility.id).length,
          canEdit: canUpdate,
          archived: {
            departments: listRecords("departments").filter((d) => d.facilityId === facility.id && d.recordStatus === "archived"),
            wards: listRecords("wards").filter((w) => w.facilityId === facility.id && w.recordStatus === "archived"),
          },
        });
      }
      visit(facility.id, depth + 1);
    }
  };
  visit(null, 0);

  return {
    can: { create: can(user.role, "facilities", "create") },
    rows,
    closed: can(user.role, "facilities", "create") ? listRecords("facilities").filter((f) => f.recordStatus === "archived") : [],
    parents: all.filter((f) => f.type === "main-hospital" || f.type === "sub-hospital"),
  };
}

/** "Abuja" → "MDH-ABU", adding a number if that code is taken. */
export function suggestFacilityCode(city: string): string {
  const letters = city.replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase();
  if (letters.length < 3) return "";
  const base = `${getHospitalProfile().code}-${letters}`;
  const taken = new Set(listRecords("facilities").map((f) => f.code));
  if (!taken.has(base)) return base;
  for (let n = 2; n < 10; n++) if (!taken.has(`${base}${n}`)) return `${base}${n}`;
  return "";
}
