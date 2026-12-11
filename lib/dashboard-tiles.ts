/**
 * Which headline numbers each role sees on its dashboard.
 * Pure function: stats in, tiles out.
 */
import type { LucideIcon } from "lucide-react";
import {
  BedDouble,
  Banknote,
  CalendarClock,
  ClipboardList,
  FileClock,
  FileWarning,
  FlaskConical,
  HandCoins,
  IdCard,
  PackageSearch,
  Pill,
  ScanLine,
  Scissors,
  ShieldCheck,
  Stethoscope,
  UserPlus,
  Wallet,
  Soup,
  UtensilsCrossed,
} from "lucide-react";
import type { DashboardStats } from "@/lib/data";
import type { RoleId } from "@/lib/types";
import { formatNairaWhole } from "@/lib/utils/money";

export interface Tile {
  label: string;
  value: string;
  hint?: string;
  icon: LucideIcon;
  /** Colour of the icon square. "warn" and "danger" draw attention. */
  tone: "brand" | "ok" | "warn" | "danger" | "info" | "violet";
}

const n = (value: number) => value.toLocaleString("en-NG");
/** Use the warning colour only when there is something to act on. */
const attention = (value: number, calm: Tile["tone"], alarm: Tile["tone"] = "warn"): Tile["tone"] => (value > 0 ? alarm : calm);

export function tilesFor(role: RoleId, s: DashboardStats): Tile[] {
  const visits: Tile = { label: "Visits today", value: n(s.visitsToday), hint: `${n(s.inQueue)} still in the queue`, icon: Stethoscope, tone: "brand" };
  const queue: Tile = { label: "Waiting in queue", value: n(s.inQueue), hint: `${n(s.appointmentsToday)} appointments today`, icon: CalendarClock, tone: "brand" };
  const beds: Tile = { label: "Bed occupancy", value: `${s.occupancyPercent}%`, hint: `${n(s.bedsOccupied)} of ${n(s.bedsTotal)} beds, ${n(s.admitted)} admitted`, icon: BedDouble, tone: "violet" };
  const revenue: Tile = { label: "Collected today", value: formatNairaWhole(s.revenueTodayKobo), hint: `${formatNairaWhole(s.revenue30DaysKobo)} in the last 30 days`, icon: Banknote, tone: "ok" };
  const outstanding: Tile = { label: "Outstanding balances", value: formatNairaWhole(s.outstandingKobo), hint: "Owed by patients", icon: Wallet, tone: attention(s.outstandingKobo, "info") };
  const claimsOpen = s.claimsByStatus.submitted + s.claimsByStatus.queried;
  const claims: Tile = {
    label: "Claims with HMOs",
    value: n(claimsOpen),
    hint: `${n(s.claimsByStatus.queried)} queried, ${n(s.claimsByStatus.approved)} awaiting payment`,
    icon: ShieldCheck,
    tone: attention(s.claimsByStatus.queried, "info"),
  };
  const stock: Tile = { label: "Low stock items", value: n(s.lowStockItems), hint: `${n(s.expiringBatches)} with expiring or expired batches`, icon: PackageSearch, tone: attention(s.lowStockItems, "ok") };
  const licences: Tile = { label: "Licence alerts", value: n(s.licenceAlerts), hint: "Expired or due within 90 days", icon: IdCard, tone: attention(s.licenceAlerts, "ok", "danger") };
  const lab: Tile = { label: "Lab orders pending", value: n(s.labPending), hint: "Not yet authorised", icon: FlaskConical, tone: "info" };
  const imaging: Tile = { label: "Imaging pending", value: n(s.imagingPending), hint: "Not yet reported", icon: ScanLine, tone: "violet" };
  const rx: Tile = { label: "Prescriptions to dispense", value: n(s.prescriptionsPending), hint: "Waiting at the pharmacy", icon: Pill, tone: attention(s.prescriptionsPending, "ok") };
  const theatre: Tile = { label: "Operations today", value: n(s.theatreToday), hint: "On the theatre list", icon: Scissors, tone: "violet" };
  const leave: Tile = { label: "Leave requests", value: n(s.pendingLeave), hint: "Waiting for a decision", icon: FileClock, tone: attention(s.pendingLeave, "info") };
  const tasks: Tile = { label: "Open tasks", value: n(s.openTasks), hint: "Cleaning and porterage", icon: ClipboardList, tone: "brand" };

  switch (role) {
    case "group-super-admin":
    case "facility-admin":
      return [visits, beds, revenue, outstanding, claims, stock, licences, leave];
    case "doctor":
    case "specialist":
      return [queue, lab, imaging, role === "specialist" ? theatre : beds];
    case "nurse":
      return [queue, beds, rx, tasks];
    case "pharmacist":
      return [rx, stock];
    case "lab-scientist":
      return [lab, visits];
    case "radiographer":
      return [imaging, visits];
    case "front-desk":
      return [queue, visits, { label: "Patients registered", value: n(s.patientsRegistered), hint: "At this facility", icon: UserPlus, tone: "ok" }];
    case "cashier":
      return [
        revenue,
        outstanding,
        { label: "Draft claims", value: n(s.claimsByStatus.draft), hint: "Not yet sent to the HMO", icon: FileWarning, tone: attention(s.claimsByStatus.draft, "info") },
      ];
    case "administrator":
      return [licences];
    case "hr-officer":
      return [licences, leave];
    case "hmo-rep":
      return [
        { label: "Pre-authorisations to review", value: n(s.preAuthsPending), hint: "Requested by hospitals", icon: FileClock, tone: attention(s.preAuthsPending, "info") },
        { label: "Claims to review", value: n(s.claimsByStatus.submitted), hint: "Submitted, not yet decided", icon: ShieldCheck, tone: attention(s.claimsByStatus.submitted, "info") },
        { label: "Queried", value: n(s.claimsByStatus.queried), hint: "Waiting on the hospital", icon: FileWarning, tone: "violet" },
        { label: "Approved, not yet paid", value: n(s.claimsByStatus.approved), hint: "Due for settlement", icon: HandCoins, tone: "ok" },
      ];
    case "store-officer":
      return [stock];
    case "theatre-coordinator":
      return [theatre, beds];
    case "mortuary-attendant":
    case "dispatcher":
    case "paramedic":
    case "emt":
    case "ambulance-driver":
    case "quality-officer":
      // Their measures are shown in the quality panel below instead
      return [];
    case "catering-officer":
      return [
        { label: "Cafeteria takings today", value: formatNairaWhole(s.cafeteriaTodayKobo), hint: `${n(s.cafeteriaSalesToday)} sales`, icon: UtensilsCrossed, tone: "ok" },
        { label: "Patients to feed", value: n(s.admitted), hint: `${n(s.specialDiets)} on a special diet`, icon: Soup, tone: "violet" },
      ];
    default:
      return [tasks];
  }
}
