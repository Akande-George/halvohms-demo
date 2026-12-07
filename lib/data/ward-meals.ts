/**
 * Ward meals: the diet a nurse or doctor orders for each inpatient, and the
 * kitchen's meal rounds. The kitchen sees bed, name, diet and allergies only
 * (minimum data); nothing else from the record.
 */
import type { DietOrder, DietType, Encounter, ID, MealDelivery, MealTime, Ward } from "@/lib/types";
import { can } from "@/lib/permissions";
import { lagosDate, nowIso } from "@/lib/utils/time";
import { assertCan, assertFacilityAccess } from "./access";
import { logAudit } from "./audit";
import { dietOrderSchema, type DietOrderInput } from "./cafeteria-schemas";
import { NotFoundError, RuleError } from "./errors";
import { activeOnly, findRecord, insertRecord, listRecords, updateRecord } from "./records";
import { staffName } from "./staff";

export interface MealPatient {
  encounterId: ID;
  bed: string;
  name: string;
  allergies: string[];
  diet: DietType;
  /** True when no diet has been ordered yet (shown as normal) */
  dietDefault: boolean;
  note?: string;
  orderedBy?: string;
  orderedAt?: string;
}

export interface MealWard {
  ward: Ward;
  patients: MealPatient[];
  /** How many of each diet to cook for this ward */
  counts: Partial<Record<DietType, number>>;
  /** Meals already sent today */
  sent: Partial<Record<MealTime, MealDelivery>>;
}

export interface WardMealsView {
  wards: MealWard[];
  totals: Partial<Record<DietType, number>>;
  can: { orderDiet: boolean; markSent: boolean };
}

/** "MMW-A1", or "" if the bed is unknown. */
export function bedLabelFor(encounter: Encounter): string {
  const bedId = encounter.hospitalisation?.bedId;
  return (bedId && findRecord("beds", bedId)?.label) || "";
}

function admitted(facilityId: ID): Encounter[] {
  return activeOnly(listRecords("encounters")).filter((e) => e.facilityId === facilityId && e.class === "IMP" && e.hospitalisation && !e.hospitalisation.dischargedAt);
}

function currentDiet(encounterId: ID): DietOrder | undefined {
  return activeOnly(listRecords("dietOrders")).find((d) => d.encounterId === encounterId && d.orderStatus === "active");
}

/** Every ward at the facility with each patient's diet, and which meals went out today. */
export function getWardMeals(facilityId: ID): WardMealsView {
  const user = assertCan("diet", "view");
  assertFacilityAccess(user, facilityId, "Those wards");
  const today = lagosDate();
  const deliveries = activeOnly(listRecords("mealDeliveries")).filter((d) => d.facilityId === facilityId && d.date === today);
  const stays = admitted(facilityId);
  const totals: Partial<Record<DietType, number>> = {};

  const wards = activeOnly(listRecords("wards"))
    .filter((w) => w.facilityId === facilityId)
    .map((ward): MealWard => {
      const patients = stays
        .filter((e) => {
          const bed = e.hospitalisation?.bedId ? findRecord("beds", e.hospitalisation.bedId) : undefined;
          return bed?.wardId === ward.id;
        })
        .map((e): MealPatient => {
          const p = findRecord("patients", e.patientId)!;
          const order = currentDiet(e.id);
          return {
            encounterId: e.id,
            bed: bedLabelFor(e),
            name: `${p.name.given} ${p.name.family}`,
            // The kitchen needs allergies to cook safely
            allergies: p.allergies.map((a) => a.substance),
            diet: order?.diet ?? "normal",
            dietDefault: !order,
            note: order?.note || undefined,
            orderedBy: order ? staffName(findRecord("practitioners", order.orderedBy) ?? { name: { given: "", family: "" } }) : undefined,
            orderedAt: order?.orderedAt,
          };
        })
        .sort((a, b) => a.bed.localeCompare(b.bed, undefined, { numeric: true }));
      const counts: Partial<Record<DietType, number>> = {};
      for (const p of patients) {
        counts[p.diet] = (counts[p.diet] ?? 0) + 1;
        totals[p.diet] = (totals[p.diet] ?? 0) + 1;
      }
      const sent: MealWard["sent"] = {};
      for (const d of deliveries.filter((d) => d.wardId === ward.id)) sent[d.meal] = d;
      return { ward, patients, counts, sent };
    })
    .filter((w) => w.patients.length > 0);

  return { wards, totals, can: { orderDiet: can(user, "diet", "create"), markSent: can(user, "diet", "update") } };
}

/** Order a diet for an admitted patient. It replaces the one before (kept on record). */
export function setDietOrder(encounterId: ID, input: DietOrderInput): DietOrder {
  const user = assertCan("diet", "create");
  const stay = findRecord("encounters", encounterId);
  if (!stay || stay.recordStatus !== "active" || stay.class !== "IMP" || !stay.hospitalisation) throw new NotFoundError("Admission", encounterId);
  assertFacilityAccess(user, stay.facilityId, "That patient");
  if (stay.hospitalisation.dischargedAt) throw new RuleError("This patient has gone home.");
  const data = dietOrderSchema.parse(input);
  const old = currentDiet(encounterId);
  if (old && old.diet === data.diet && (old.note ?? "") === data.note) throw new RuleError("That diet is already ordered.");
  if (old) updateRecord("dietOrders", old.id, { orderStatus: "replaced" }, user.id);
  const order = insertRecord(
    "dietOrders",
    {
      resourceType: "NutritionOrder",
      facilityId: stay.facilityId,
      patientId: stay.patientId,
      encounterId,
      diet: data.diet,
      note: data.note || undefined,
      orderStatus: "active",
      orderedAt: nowIso(),
      orderedBy: user.id,
    },
    user.id,
    "diet",
  );
  logAudit({ action: "create", resourceType: "NutritionOrder", resourceId: order.id, patientId: stay.patientId, facilityId: stay.facilityId, summary: `Diet set to ${data.diet}` });
  return order;
}

/** The kitchen sends one meal round to a ward. Patients nil by mouth are not fed. */
export function markMealSent(wardId: ID, meal: MealTime): MealDelivery {
  const user = assertCan("diet", "update");
  const ward = findRecord("wards", wardId);
  if (!ward || ward.recordStatus !== "active") throw new NotFoundError("Ward", wardId);
  assertFacilityAccess(user, ward.facilityId, "That ward");
  const today = lagosDate();
  if (activeOnly(listRecords("mealDeliveries")).some((d) => d.wardId === wardId && d.date === today && d.meal === meal)) throw new RuleError(`Today's ${meal} has already gone to ${ward.name}.`);
  const view = getWardMeals(ward.facilityId).wards.find((w) => w.ward.id === wardId);
  const servings = (view?.patients ?? []).filter((p) => p.diet !== "nil-by-mouth").length;
  if (servings === 0) throw new RuleError(`No one on ${ward.name} is due a meal.`);
  return insertRecord("mealDeliveries", { facilityId: ward.facilityId, wardId, date: today, meal, servings, sentAt: nowIso() }, user.id, "meal");
}
