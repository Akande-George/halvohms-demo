/**
 * Which headline numbers each role sees on its dashboard.
 * Pure function: stats in, tiles out.
 */
import type { DashboardStats } from "@/lib/data";
import type { RoleId } from "@/lib/types";
import { formatNairaWhole } from "@/lib/utils/money";

export interface Tile {
  label: string;
  value: string;
  hint?: string;
  /** "warn" and "alert" draw attention (amber, red) */
  tone?: "default" | "warn" | "alert";
}

const n = (value: number) => value.toLocaleString("en-NG");
const warnIf = (value: number, tone: Tile["tone"] = "warn"): Tile["tone"] => (value > 0 ? tone : "default");

export function tilesFor(role: RoleId, s: DashboardStats): Tile[] {
  const visits: Tile = { label: "Visits today", value: n(s.visitsToday), hint: `${n(s.inQueue)} still in the queue` };
  const queue: Tile = { label: "Waiting in queue", value: n(s.inQueue), hint: `${n(s.appointmentsToday)} appointments today` };
  const beds: Tile = { label: "Bed occupancy", value: `${s.occupancyPercent}%`, hint: `${n(s.bedsOccupied)} of ${n(s.bedsTotal)} beds, ${n(s.admitted)} admitted` };
  const revenue: Tile = { label: "Collected today", value: formatNairaWhole(s.revenueTodayKobo), hint: `${formatNairaWhole(s.revenue30DaysKobo)} in the last 30 days` };
  const outstanding: Tile = { label: "Outstanding balances", value: formatNairaWhole(s.outstandingKobo), hint: "Owed by patients", tone: warnIf(s.outstandingKobo) };
  const claimsOpen = s.claimsByStatus.submitted + s.claimsByStatus.queried;
  const claims: Tile = { label: "Claims with HMOs", value: n(claimsOpen), hint: `${n(s.claimsByStatus.queried)} queried, ${n(s.claimsByStatus.approved)} awaiting payment`, tone: warnIf(s.claimsByStatus.queried) };
  const stock: Tile = { label: "Low stock items", value: n(s.lowStockItems), hint: `${n(s.expiringBatches)} with expiring or expired batches`, tone: warnIf(s.lowStockItems) };
  const licences: Tile = { label: "Licence alerts", value: n(s.licenceAlerts), hint: "Expired or due within 90 days", tone: warnIf(s.licenceAlerts, "alert") };
  const lab: Tile = { label: "Lab orders pending", value: n(s.labPending), hint: "Not yet authorised" };
  const imaging: Tile = { label: "Imaging pending", value: n(s.imagingPending), hint: "Not yet reported" };
  const rx: Tile = { label: "Prescriptions to dispense", value: n(s.prescriptionsPending), tone: warnIf(s.prescriptionsPending) };
  const theatre: Tile = { label: "Operations today", value: n(s.theatreToday) };
  const leave: Tile = { label: "Leave requests", value: n(s.pendingLeave), hint: "Waiting for a decision", tone: warnIf(s.pendingLeave) };
  const tasks: Tile = { label: "Open tasks", value: n(s.openTasks), hint: "Cleaning and porterage" };

  switch (role) {
    case "group-super-admin":
    case "facility-admin":
      return [visits, beds, revenue, outstanding, claims, stock, licences, leave];
    case "doctor":
    case "specialist":
      return [queue, lab, imaging, beds, ...(role === "specialist" ? [theatre] : [])];
    case "nurse":
      return [queue, beds, rx, tasks];
    case "pharmacist":
      return [rx, stock];
    case "lab-scientist":
      return [lab, visits];
    case "radiographer":
      return [imaging, visits];
    case "front-desk":
      return [queue, visits, { label: "Patients registered", value: n(s.patientsRegistered), hint: "At this facility" }];
    case "cashier":
      return [revenue, outstanding, { label: "Draft claims", value: n(s.claimsByStatus.draft), hint: "Not yet sent to the HMO", tone: warnIf(s.claimsByStatus.draft) }];
    case "hr-officer":
      return [licences, leave];
    case "hmo-rep":
      return [
        { label: "Pre-authorisations to review", value: n(s.preAuthsPending), tone: warnIf(s.preAuthsPending) },
        { label: "Claims to review", value: n(s.claimsByStatus.submitted), tone: warnIf(s.claimsByStatus.submitted) },
        { label: "Queried, waiting on hospital", value: n(s.claimsByStatus.queried) },
        { label: "Approved, not yet paid", value: n(s.claimsByStatus.approved) },
      ];
    case "store-officer":
      return [stock];
    case "theatre-coordinator":
      return [theatre, beds];
    default:
      return [tasks];
  }
}
