/**
 * Numbers for dashboards and the group admin's cross-facility reports.
 * Everything is worked out from the stored records, so it changes as people
 * use the demo.
 */
import type { ClaimStatus, FacilityScope, ID, Kobo } from "@/lib/types";
import { sumKobo } from "@/lib/utils/money";
import { addDaysIso, lagosDate } from "@/lib/utils/time";
import { assertCan, inFacilities, payerRestriction, resolveScope } from "./access";
import { balanceDue } from "./billing-math";
import { getStockLevels } from "./inventory";
import { activeOnly, findRecord, listRecords } from "./records";
import { getLicenceAlerts } from "./staff";
import { requireUser } from "./session";

export interface DashboardStats {
  facilityIds: ID[];
  patientsRegistered: number;
  visitsToday: number;
  inQueue: number;
  appointmentsToday: number;
  admitted: number;
  bedsTotal: number;
  bedsOccupied: number;
  /** 0–100 */
  occupancyPercent: number;
  labPending: number;
  imagingPending: number;
  prescriptionsPending: number;
  theatreToday: number;
  revenueTodayKobo: Kobo;
  revenue30DaysKobo: Kobo;
  outstandingKobo: Kobo;
  claimsByStatus: Record<ClaimStatus, number>;
  preAuthsPending: number;
  lowStockItems: number;
  expiringBatches: number;
  licenceAlerts: number;
  pendingLeave: number;
  openTasks: number;
  cafeteriaTodayKobo: Kobo;
  cafeteriaSalesToday: number;
  /** Inpatients on any diet other than normal */
  specialDiets: number;
}

/**
 * Headline numbers for the facilities in scope ("all" = group roll-up).
 * Any signed-in role with a dashboard can call it; each page shows only the
 * tiles that suit the role.
 */
export function getDashboardStats(scope?: FacilityScope): DashboardStats {
  assertCan("dashboard", "view");
  const ids = resolveScope(scope);
  const here = <T extends { facilityId: ID | null; recordStatus: string }>(rows: T[]) => rows.filter((r) => r.recordStatus === "active" && inFacilities(r.facilityId, ids));
  const today = lagosDate();
  const monthAgo = addDaysIso(new Date(), -30);

  const encounters = here(listRecords("encounters"));
  const beds = here(listRecords("beds"));
  const occupied = beds.filter((b) => b.bedStatus === "occupied").length;
  const requests = here(listRecords("serviceRequests"));
  const pendingStages = ["ordered", "sample-collected", "in-progress", "resulted"];
  const payments = here(listRecords("payments"));
  const claimsByStatus = { draft: 0, submitted: 0, queried: 0, approved: 0, rejected: 0, paid: 0 } as Record<ClaimStatus, number>;
  const payerId = payerRestriction(requireUser());
  for (const c of activeOnly(listRecords("claims"))) {
    if (payerId ? c.payerId === payerId : inFacilities(c.facilityId, ids)) claimsByStatus[c.claimStatus] += 1;
  }
  const stock = getStockLevels({ scope });
  const cafeteriaToday = here(listRecords("cafeteriaSales")).filter((s) => s.saleStatus === "completed" && lagosDate(s.soldAt) === today);

  return {
    facilityIds: ids,
    patientsRegistered: activeOnly(listRecords("patients")).filter((p) => p.mrns.some((m) => ids.includes(m.facilityId))).length,
    visitsToday: encounters.filter((e) => lagosDate(e.periodStart) === today).length,
    inQueue: encounters.filter((e) => e.class !== "IMP" && lagosDate(e.periodStart) === today && ["arrived", "triaged", "in-progress"].includes(e.encounterStatus)).length,
    appointmentsToday: here(listRecords("appointments")).filter((a) => lagosDate(a.start) === today).length,
    admitted: encounters.filter((e) => e.class === "IMP" && e.hospitalisation && !e.hospitalisation.dischargedAt).length,
    bedsTotal: beds.length,
    bedsOccupied: occupied,
    occupancyPercent: beds.length ? Math.round((occupied / beds.length) * 100) : 0,
    labPending: requests.filter((r) => r.category === "laboratory" && pendingStages.includes(r.stage)).length,
    imagingPending: requests.filter((r) => r.category === "imaging" && pendingStages.includes(r.stage)).length,
    prescriptionsPending: here(listRecords("medicationRequests")).filter((m) => m.requestStatus === "active" && m.dispenseStatus !== "dispensed").length,
    theatreToday: here(listRecords("theatreBookings")).filter((b) => lagosDate(b.scheduledStart) === today && b.bookingStatus !== "cancelled").length,
    revenueTodayKobo: sumKobo(payments.filter((p) => lagosDate(p.receivedAt) === today).map((p) => p.amountKobo)),
    revenue30DaysKobo: sumKobo(payments.filter((p) => p.receivedAt >= monthAgo).map((p) => p.amountKobo)),
    outstandingKobo: sumKobo(here(listRecords("invoices")).map(balanceDue)),
    claimsByStatus,
    preAuthsPending: activeOnly(listRecords("preAuthorisations")).filter((p) => (payerId ? p.payerId === payerId : inFacilities(p.facilityId, ids)) && p.preAuthStatus === "requested").length,
    lowStockItems: stock.filter((s) => s.lowStock).length,
    expiringBatches: stock.filter((s) => s.expiringSoon || s.expiredQuantity > 0).length,
    licenceAlerts: getLicenceAlerts(scope).length,
    pendingLeave: here(listRecords("leaveRequests")).filter((l) => l.leaveStatus === "pending").length,
    openTasks: here(listRecords("workTasks")).filter((t) => t.taskStatus !== "done").length,
    // Money taken at the till today (meals on hospital bills are counted with billing)
    cafeteriaTodayKobo: sumKobo(cafeteriaToday.filter((s) => s.paymentMethod !== "patient-bill").map((s) => s.totalKobo)),
    cafeteriaSalesToday: cafeteriaToday.length,
    specialDiets: here(listRecords("dietOrders")).filter((d) => d.orderStatus === "active" && d.diet !== "normal" && encounters.some((e) => e.id === d.encounterId && !e.hospitalisation?.dischargedAt)).length,
  };
}

export interface FacilityComparisonRow {
  facilityId: ID;
  name: string;
  code: string;
  patients: number;
  visits30Days: number;
  admitted: number;
  occupancyPercent: number;
  revenue30DaysKobo: Kobo;
  outstandingKobo: Kobo;
  claimsAwaitingKobo: Kobo;
}

/** One row per facility, for the group admin's cross-facility report. */
export function getFacilityComparison(): FacilityComparisonRow[] {
  assertCan("reports", "view");
  const monthAgo = addDaysIso(new Date(), -30);
  return resolveScope("all").map((facilityId) => {
    const facility = findRecord("facilities", facilityId)!;
    const only = <T extends { facilityId: ID | null; recordStatus: string }>(rows: T[]) => rows.filter((r) => r.recordStatus === "active" && r.facilityId === facilityId);
    const beds = only(listRecords("beds"));
    const occupied = beds.filter((b) => b.bedStatus === "occupied").length;
    const encounters = only(listRecords("encounters"));
    return {
      facilityId,
      name: facility.name,
      code: facility.code,
      patients: activeOnly(listRecords("patients")).filter((p) => p.mrns.some((m) => m.facilityId === facilityId)).length,
      visits30Days: encounters.filter((e) => e.periodStart >= monthAgo).length,
      admitted: encounters.filter((e) => e.class === "IMP" && e.hospitalisation && !e.hospitalisation.dischargedAt).length,
      occupancyPercent: beds.length ? Math.round((occupied / beds.length) * 100) : 0,
      revenue30DaysKobo: sumKobo(only(listRecords("payments")).filter((p) => p.receivedAt >= monthAgo).map((p) => p.amountKobo)),
      outstandingKobo: sumKobo(only(listRecords("invoices")).map(balanceDue)),
      claimsAwaitingKobo: sumKobo(only(listRecords("claims")).filter((c) => c.claimStatus === "submitted" || c.claimStatus === "approved" || c.claimStatus === "queried").map((c) => c.totalKobo)),
    };
  });
}

/** Top diagnoses (ICD-10) in the last `days` days. */
export function getTopDiagnoses(scope?: FacilityScope, days = 90, limit = 10): { code: string; display: string; count: number }[] {
  assertCan("reports", "view");
  const ids = resolveScope(scope);
  const since = addDaysIso(new Date(), -days);
  const counts = new Map<string, { code: string; display: string; count: number }>();
  for (const c of activeOnly(listRecords("conditions"))) {
    if (!ids.includes(c.facilityId) || c.createdAt < since) continue;
    const entry = counts.get(c.code.code) ?? { code: c.code.code, display: c.code.display, count: 0 };
    entry.count += 1;
    counts.set(c.code.code, entry);
  }
  return [...counts.values()].sort((a, b) => b.count - a.count).slice(0, limit);
}
