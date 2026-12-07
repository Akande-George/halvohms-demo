/**
 * The cafeteria: the menu and the till.
 * Staff and visitors pay at the till; an admitted patient's meal can go on
 * their hospital bill instead (a real charge on the invoice, self-pay).
 */
import type { CafeteriaSale, Facility, FacilityScope, ID, MenuCategory, MenuItem, Practitioner } from "@/lib/types";
import { can } from "@/lib/permissions";
import { pad } from "@/lib/utils/ids";
import { nairaToKobo, sumKobo } from "@/lib/utils/money";
import { lagosDate, nowIso } from "@/lib/utils/time";
import { assertCan, assertFacilityAccess, resolveScope } from "./access";
import { logAudit } from "./audit";
import { postCharge, reverseCharge } from "./billing";
import { menuItemSchema, priceChangeSchema, saleSchema, voidSaleSchema, type MenuItemInput, type SaleInput } from "./cafeteria-schemas";
import { NotFoundError, RuleError } from "./errors";
import { activeOnly, findRecord, insertRecord, listRecords, updateRecord } from "./records";
import { staffName } from "./staff";
import { bedLabelFor } from "./ward-meals";

export interface CafeteriaDesk {
  facility: Facility;
  /** Every facility in scope with a cafeteria, for the switcher hint */
  hasCafeteria: boolean;
  menu: MenuItem[];
  sales: SaleRow[];
  totals: { count: number; takenKobo: number; billedKobo: number; byMethod: Record<CafeteriaSale["paymentMethod"], number> };
  /** People who can buy: staff at this facility, and admitted patients (bed and name only) */
  buyers: { staff: { id: ID; name: string }[]; patients: { encounterId: ID; name: string; bed: string }[] };
  can: { sell: boolean; manage: boolean; approve: boolean };
}

export interface SaleRow extends CafeteriaSale {
  buyerName: string;
  servedByName: string;
}

export const CATEGORY_ORDER: MenuCategory[] = ["breakfast", "mains", "swallow", "protein", "snacks", "drinks"];

function nameOf(id?: ID): string {
  const p = id ? findRecord("practitioners", id) : undefined;
  return p ? staffName(p) : "";
}

/** The facility the cafeteria works on: one facility, never "All facilities". */
function cafeteriaFacility(user: Practitioner, facilityId: ID): Facility {
  const facility = findRecord("facilities", facilityId);
  if (!facility || facility.recordStatus !== "active") throw new NotFoundError("Facility", facilityId);
  assertFacilityAccess(user, facilityId, "That cafeteria");
  return facility;
}

/** Facilities in scope that run a cafeteria. */
export function getCafeteriaFacilities(scope?: FacilityScope): Facility[] {
  assertCan("cafeteria", "view");
  const ids = resolveScope(scope);
  return activeOnly(listRecords("facilities")).filter((f) => ids.includes(f.id) && f.hasCafeteria);
}

/** Everything for the cafeteria page at one facility: menu, today's sales and who can do what. */
export function getCafeteriaDesk(facilityId: ID): CafeteriaDesk {
  const user = assertCan("cafeteria", "view");
  const facility = cafeteriaFacility(user, facilityId);
  const sell = can(user, "cafeteria", "create");
  const menu = activeOnly(listRecords("menuItems"))
    .filter((m) => m.facilityId === facilityId)
    .sort((a, b) => CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category) || a.name.localeCompare(b.name));

  // Only the till sees sales and who is buying; other staff just read the menu
  const today = lagosDate();
  const sales: SaleRow[] = sell
    ? activeOnly(listRecords("cafeteriaSales"))
        .filter((s) => s.facilityId === facilityId && lagosDate(s.soldAt) === today)
        .sort((a, b) => b.soldAt.localeCompare(a.soldAt))
        .map((s) => ({ ...s, buyerName: buyerName(s), servedByName: nameOf(s.createdBy) }))
    : [];
  const done = sales.filter((s) => s.saleStatus === "completed");
  const byMethod = { cash: 0, pos: 0, "bank-transfer": 0, "patient-bill": 0 };
  for (const s of done) byMethod[s.paymentMethod] += s.totalKobo;

  return {
    facility,
    hasCafeteria: !!facility.hasCafeteria,
    menu,
    sales,
    totals: {
      count: done.length,
      takenKobo: sumKobo(done.filter((s) => s.paymentMethod !== "patient-bill").map((s) => s.totalKobo)),
      billedKobo: byMethod["patient-bill"],
      byMethod,
    },
    buyers: sell ? buyersAt(facilityId) : { staff: [], patients: [] },
    can: { sell, manage: can(user, "cafeteria", "update"), approve: can(user, "cafeteria", "approve") },
  };
}

function buyerName(s: CafeteriaSale): string {
  if (s.customer === "staff") return nameOf(s.staffId) || "Staff";
  if (s.customer === "patient") {
    const p = s.patientId ? findRecord("patients", s.patientId) : undefined;
    return p ? `${p.name.given} ${p.name.family}` : "Patient";
  }
  return "Visitor";
}

/** Staff and admitted patients at the facility. Patients show bed and name only (minimum data). */
function buyersAt(facilityId: ID): CafeteriaDesk["buyers"] {
  const staff = activeOnly(listRecords("practitioners"))
    .filter((p) => p.employmentStatus === "active" && p.facilityIds.includes(facilityId) && p.role !== "hmo-rep")
    .map((p) => ({ id: p.id, name: staffName(p) }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const patients = activeOnly(listRecords("encounters"))
    .filter((e) => e.facilityId === facilityId && e.class === "IMP" && e.hospitalisation && !e.hospitalisation.dischargedAt)
    .map((e) => {
      const p = findRecord("patients", e.patientId);
      return { encounterId: e.id, name: p ? `${p.name.given} ${p.name.family}` : "Patient", bed: bedLabelFor(e) };
    })
    .sort((a, b) => a.bed.localeCompare(b.bed, undefined, { numeric: true }));
  return { staff, patients };
}

// ─── Menu ───────────────────────────────────────────────────────────────

function assertHasCafeteria(facility: Facility) {
  if (!facility.hasCafeteria) throw new RuleError(`${facility.name} has no cafeteria.`);
}

/** Add a dish to a facility's menu. */
export function addMenuItem(facilityId: ID, input: MenuItemInput): MenuItem {
  const user = assertCan("cafeteria", "update");
  const facility = cafeteriaFacility(user, facilityId);
  assertHasCafeteria(facility);
  const data = menuItemSchema.parse(input);
  const clash = activeOnly(listRecords("menuItems")).some((m) => m.facilityId === facilityId && m.name.toLowerCase() === data.name.toLowerCase());
  if (clash) throw new RuleError(`${data.name} is already on the menu.`);
  const item = insertRecord(
    "menuItems",
    {
      resourceType: "NutritionProduct",
      facilityId,
      name: data.name,
      description: data.description,
      category: data.category,
      priceKobo: nairaToKobo(data.priceNaira),
      available: true,
      dietTags: data.dietTags,
    },
    user.id,
    "menu",
  );
  logAudit({ action: "create", resourceType: "NutritionProduct", resourceId: item.id, facilityId, summary: `Added ${item.name} to the menu` });
  return item;
}

function getMenuItem(id: ID): MenuItem {
  const item = findRecord("menuItems", id);
  if (!item || item.recordStatus !== "active") throw new NotFoundError("Menu item", id);
  return item;
}

/** Mark a dish sold out for today, or back on. */
export function setMenuItemAvailable(id: ID, available: boolean): MenuItem {
  const user = assertCan("cafeteria", "update");
  const item = getMenuItem(id);
  cafeteriaFacility(user, item.facilityId);
  return updateRecord("menuItems", id, { available }, user.id);
}

/** Change a dish's price. Only a catering manager or admin, and the reason is logged. */
export function changeMenuPrice(id: ID, input: { priceNaira: number | string; reason: string }): MenuItem {
  const user = assertCan("cafeteria", "approve");
  const item = getMenuItem(id);
  cafeteriaFacility(user, item.facilityId);
  const data = priceChangeSchema.parse(input);
  const priceKobo = nairaToKobo(data.priceNaira);
  if (priceKobo === item.priceKobo) throw new RuleError("That is already the price.");
  const saved = updateRecord("menuItems", id, { priceKobo }, user.id);
  logAudit({ action: "update", resourceType: "NutritionProduct", resourceId: id, facilityId: item.facilityId, summary: `Changed the price of ${item.name}`, reason: data.reason });
  return saved;
}

/** Take a dish off the menu for good. It stays in the records (archived), so old sales still read correctly. */
export function archiveMenuItem(id: ID): MenuItem {
  const user = assertCan("cafeteria", "approve");
  const item = getMenuItem(id);
  cafeteriaFacility(user, item.facilityId);
  const saved = updateRecord("menuItems", id, { recordStatus: "archived" }, user.id);
  logAudit({ action: "update", resourceType: "NutritionProduct", resourceId: id, facilityId: item.facilityId, summary: `Took ${item.name} off the menu` });
  return saved;
}

// ─── Till ───────────────────────────────────────────────────────────────

function nextSaleNumber(facility: Facility): string {
  const count = listRecords("cafeteriaSales").filter((s) => s.facilityId === facility.id).length;
  return `CAF-${facility.code.split("-").pop()}-${pad(count + 1, 5)}`;
}

/**
 * Ring up a sale. Prices come from the menu (never from the form).
 * A patient's meal on "patient-bill" adds a self-pay line to their hospital invoice.
 */
export function recordSale(facilityId: ID, input: SaleInput): CafeteriaSale {
  const user = assertCan("cafeteria", "create");
  const facility = cafeteriaFacility(user, facilityId);
  assertHasCafeteria(facility);
  const data = saleSchema.parse(input);

  const lines = data.lines.map((l) => {
    const item = findRecord("menuItems", l.menuItemId);
    if (!item || item.recordStatus !== "active" || item.facilityId !== facilityId) throw new RuleError("That item is not on this cafeteria's menu.");
    if (!item.available) throw new RuleError(`${item.name} is sold out today.`);
    return { menuItemId: item.id, name: item.name, quantity: l.quantity, unitPriceKobo: item.priceKobo, totalKobo: item.priceKobo * l.quantity };
  });

  let patientId: ID | undefined;
  if (data.customer === "patient") {
    const stay = findRecord("encounters", data.encounterId!);
    if (!stay || stay.facilityId !== facilityId || stay.class !== "IMP" || !stay.hospitalisation || stay.hospitalisation.dischargedAt) throw new RuleError("Choose a patient who is on a ward here.");
    patientId = stay.patientId;
  }
  if (data.customer === "staff") {
    const buyer = findRecord("practitioners", data.staffId!);
    if (!buyer || !buyer.facilityIds.includes(facilityId)) throw new RuleError("Choose a staff member who works here.");
  }

  const sale = insertRecord(
    "cafeteriaSales",
    {
      resourceType: "ChargeItem",
      facilityId,
      saleNumber: nextSaleNumber(facility),
      customer: data.customer,
      staffId: data.customer === "staff" ? data.staffId : undefined,
      patientId,
      encounterId: data.customer === "patient" ? data.encounterId : undefined,
      lines,
      totalKobo: sumKobo(lines.map((l) => l.totalKobo)),
      paymentMethod: data.paymentMethod,
      saleStatus: "completed",
      soldAt: nowIso(),
    },
    user.id,
    "caf",
  );

  if (data.paymentMethod === "patient-bill") {
    // One invoice line for the whole meal. Meals are not covered by HMO plans, so the patient pays.
    postCharge(
      {
        patientId: patientId!,
        facilityId,
        encounterId: data.encounterId,
        category: "meals",
        code: `CAF-${sale.saleNumber}`,
        description: `Cafeteria: ${lines.map((l) => `${l.quantity} × ${l.name}`).join(", ")}`,
        unitPriceKobo: sale.totalKobo,
        sourceType: "CafeteriaSale",
        sourceId: sale.id,
      },
      user.id,
    );
    logAudit({ action: "update", resourceType: "Invoice", patientId, facilityId, summary: `Cafeteria meal ${sale.saleNumber} added to the hospital bill` });
  }
  return sale;
}

/** Void a sale made in error. Kept on record; a billed meal is reversed on the invoice. */
export function voidSale(id: ID, input: { reason: string }): CafeteriaSale {
  const user = assertCan("cafeteria", "approve");
  const sale = findRecord("cafeteriaSales", id);
  if (!sale || sale.recordStatus !== "active") throw new NotFoundError("Sale", id);
  cafeteriaFacility(user, sale.facilityId);
  if (sale.saleStatus === "voided") throw new RuleError("This sale is already voided.");
  const { reason } = voidSaleSchema.parse(input);
  if (sale.paymentMethod === "patient-bill") reverseCharge("CafeteriaSale", sale.id, user.id, reason);
  const saved = updateRecord("cafeteriaSales", id, { saleStatus: "voided", voidReason: reason }, user.id);
  logAudit({ action: "update", resourceType: "ChargeItem", resourceId: id, patientId: sale.patientId, facilityId: sale.facilityId, summary: `Voided cafeteria sale ${sale.saleNumber}`, reason });
  return saved;
}
