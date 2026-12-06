/**
 * Cross-facility reports. Each role sees only its own sections:
 * admins see activity, money and diagnoses; HR sees staffing; an HMO rep sees
 * only their own HMO's claims and pre-authorisations.
 */
import type { ClaimStatus, FacilityScope, ID, Kobo, RoleId } from "@/lib/types";
import { can, ROLE_LABELS } from "@/lib/permissions";
import { sumKobo } from "@/lib/utils/money";
import { addDaysIso, lagosDate } from "@/lib/utils/time";
import { assertCan, payerRestriction, resolveScope } from "./access";
import { logAudit } from "./audit";
import { balanceDue } from "./billing-math";
import { activeOnly, findRecord, listRecords } from "./records";
import { getTopDiagnoses } from "./reports";
import { getLicenceAlerts } from "./staff";

export const REPORT_PERIODS = [7, 30, 90] as const;
export type ReportPeriod = (typeof REPORT_PERIODS)[number];

const CLAIM_STATUSES: ClaimStatus[] = ["draft", "submitted", "queried", "approved", "rejected", "paid"];
const emptyCounts = () => Object.fromEntries(CLAIM_STATUSES.map((s) => [s, 0])) as Record<ClaimStatus, number>;

export interface ActivityRow {
  facilityId: ID;
  name: string;
  visits: number;
  newPatients: number;
  admissions: number;
  discharges: number;
  occupancyPercent: number;
  /** Average length of stay for patients discharged in the period, in days */
  averageStayDays: number | null;
  labTests: number;
  /** Median hours from order to authorised result */
  labTurnaroundHours: number | null;
  dispensed: number;
}

export interface MoneyRow {
  facilityId: ID;
  name: string;
  billedKobo: Kobo;
  collectedKobo: Kobo;
  outstandingKobo: Kobo;
  claimsAwaitingKobo: Kobo;
}

export interface PayerRow {
  payerId: ID;
  name: string;
  counts: Record<ClaimStatus, number>;
  claimedKobo: Kobo;
  approvedKobo: Kobo;
  paidKobo: Kobo;
}

export interface StaffingRow {
  facilityId: ID;
  name: string;
  headcount: number;
  clinical: number;
  onLeave: number;
  licenceAlerts: number;
  /** Share of working days people turned up (present or late), 0–100 */
  attendancePercent: number | null;
  byRole: { role: RoleId; label: string; count: number }[];
}

export interface GroupReport {
  days: ReportPeriod;
  from: string;
  sections: { activity: boolean; money: boolean; diagnoses: boolean; staffing: boolean; payer: boolean };
  canExport: boolean;
  activity: ActivityRow[];
  money: MoneyRow[];
  payers: PayerRow[];
  diagnoses: { code: string; display: string; count: number }[];
  staffing: StaffingRow[];
  /** For HMO reps: their HMO's name */
  payerName?: string;
  preAuths?: { requested: number; approved: number; queried: number; denied: number };
}

const median = (values: number[]) => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};
const round1 = (n: number | null) => (n === null ? null : Math.round(n * 10) / 10);

export function getGroupReport(scope: FacilityScope | undefined, days: ReportPeriod): GroupReport {
  const user = assertCan("reports", "view");
  const since = addDaysIso(new Date(), -days);
  const ids = resolveScope(scope);
  const facilities = ids.map((id) => findRecord("facilities", id)!).filter((f) => f.recordStatus === "active");
  const payerId = payerRestriction(user);
  const report: GroupReport = {
    days,
    from: lagosDate(since),
    sections: {
      // An HMO rep only ever sees their own HMO's figures
      activity: !payerId && can(user.role, "encounters", "view"),
      money: !payerId && can(user.role, "billing", "view"),
      diagnoses: !payerId && can(user.role, "diagnoses", "view"),
      staffing: !payerId && can(user.role, "hr", "view"),
      payer: !!payerId,
    },
    canExport: can(user.role, "reports", "export"),
    activity: [],
    money: [],
    payers: [],
    diagnoses: [],
    staffing: [],
  };
  const at = <T extends { facilityId: ID | null; recordStatus: string }>(rows: T[], facilityId: ID) => rows.filter((r) => r.recordStatus === "active" && r.facilityId === facilityId);

  const claims = activeOnly(listRecords("claims"));
  const responses = activeOnly(listRecords("claimResponses"));
  const payerRows = (rows: typeof claims): PayerRow[] => {
    const byPayer = new Map<ID, PayerRow>();
    for (const c of rows.filter((c) => c.createdAt >= since)) {
      const payer = findRecord("payers", c.payerId);
      const row = byPayer.get(c.payerId) ?? { payerId: c.payerId, name: payer?.name ?? c.payerId, counts: emptyCounts(), claimedKobo: 0, approvedKobo: 0, paidKobo: 0 };
      row.counts[c.claimStatus] += 1;
      row.claimedKobo += c.totalKobo;
      const response = responses.filter((r) => r.claimId === c.id).at(-1);
      if (response && (c.claimStatus === "approved" || c.claimStatus === "paid")) row.approvedKobo += response.approvedKobo;
      if (c.claimStatus === "paid" && response) row.paidKobo += response.approvedKobo;
      byPayer.set(c.payerId, row);
    }
    return [...byPayer.values()].sort((a, b) => b.claimedKobo - a.claimedKobo);
  };

  if (report.sections.payer && payerId) {
    report.payerName = findRecord("payers", payerId)?.name;
    report.payers = payerRows(claims.filter((c) => c.payerId === payerId));
    const preAuths = activeOnly(listRecords("preAuthorisations")).filter((p) => p.payerId === payerId && p.createdAt >= since);
    report.preAuths = {
      requested: preAuths.filter((p) => p.preAuthStatus === "requested").length,
      approved: preAuths.filter((p) => p.preAuthStatus === "approved").length,
      queried: preAuths.filter((p) => p.preAuthStatus === "queried").length,
      denied: preAuths.filter((p) => p.preAuthStatus === "denied").length,
    };
    return report;
  }

  if (report.sections.activity) {
    const patients = activeOnly(listRecords("patients"));
    const reports = activeOnly(listRecords("diagnosticReports"));
    report.activity = facilities.map((f) => {
      const encounters = at(listRecords("encounters"), f.id);
      const stays = encounters.filter((e) => e.class === "IMP" && e.hospitalisation);
      const discharged = stays.filter((e) => e.hospitalisation!.dischargedAt && e.hospitalisation!.dischargedAt >= since);
      const beds = at(listRecords("beds"), f.id);
      const labs = at(listRecords("serviceRequests"), f.id).filter((r) => r.category === "laboratory");
      const turnaround = labs
        .map((r) => ({ r, done: reports.find((d) => d.serviceRequestId === r.id && d.authorisedAt) }))
        .filter(({ done }) => done && done.authorisedAt! >= since)
        .map(({ r, done }) => (Date.parse(done!.authorisedAt!) - Date.parse(r.requestedAt)) / 3_600_000);
      return {
        facilityId: f.id,
        name: f.name,
        visits: encounters.filter((e) => e.periodStart >= since).length,
        newPatients: patients.filter((p) => p.mrns.some((m) => m.facilityId === f.id && m.assignedAt >= since)).length,
        admissions: stays.filter((e) => e.hospitalisation!.admittedAt >= since).length,
        discharges: discharged.length,
        occupancyPercent: beds.length ? Math.round((beds.filter((b) => b.bedStatus === "occupied").length / beds.length) * 100) : 0,
        averageStayDays: round1(discharged.length ? discharged.reduce((sum, e) => sum + (Date.parse(e.hospitalisation!.dischargedAt!) - Date.parse(e.hospitalisation!.admittedAt)) / 86_400_000, 0) / discharged.length : null),
        labTests: turnaround.length,
        labTurnaroundHours: round1(median(turnaround)),
        dispensed: at(listRecords("medicationDispenses"), f.id).filter((d) => d.handedOverAt >= since).length,
      };
    });
  }

  if (report.sections.money) {
    report.money = facilities.map((f) => {
      const invoices = at(listRecords("invoices"), f.id).filter((i) => i.invoiceStatus !== "void");
      return {
        facilityId: f.id,
        name: f.name,
        billedKobo: sumKobo(invoices.filter((i) => i.createdAt >= since).map((i) => i.totalKobo)),
        collectedKobo: sumKobo(at(listRecords("payments"), f.id).filter((p) => p.receivedAt >= since).map((p) => p.amountKobo)),
        outstandingKobo: sumKobo(invoices.map(balanceDue)),
        claimsAwaitingKobo: sumKobo(at(listRecords("claims"), f.id).filter((c) => c.claimStatus === "submitted" || c.claimStatus === "queried" || c.claimStatus === "approved").map((c) => c.totalKobo)),
      };
    });
    report.payers = payerRows(claims.filter((c) => ids.includes(c.facilityId)));
  }

  if (report.sections.diagnoses) report.diagnoses = getTopDiagnoses(scope, days, 8);

  if (report.sections.staffing) {
    const staff = activeOnly(listRecords("practitioners")).filter((p) => p.employmentStatus !== "exited" && p.role !== "group-super-admin" && p.role !== "hmo-rep");
    const alerts = getLicenceAlerts(scope);
    const attendance = activeOnly(listRecords("attendance")).filter((a) => a.date >= lagosDate(since) && a.attendanceStatus !== "on-leave");
    const today = lagosDate();
    const onLeaveToday = activeOnly(listRecords("leaveRequests")).filter((l) => l.leaveStatus === "approved" && l.startDate <= today && l.endDate >= today);
    report.staffing = facilities.map((f) => {
      const here = staff.filter((p) => p.facilityIds[0] === f.id);
      const records = attendance.filter((a) => a.facilityId === f.id);
      const roles = new Map<RoleId, number>();
      for (const p of here) roles.set(p.role, (roles.get(p.role) ?? 0) + 1);
      return {
        facilityId: f.id,
        name: f.name,
        headcount: here.length,
        clinical: here.filter((p) => !!p.licence).length,
        onLeave: here.filter((p) => p.employmentStatus === "on-leave" || onLeaveToday.some((l) => l.practitionerId === p.id)).length,
        licenceAlerts: alerts.filter((a) => a.practitioner.facilityIds[0] === f.id).length,
        attendancePercent: records.length ? Math.round((records.filter((a) => a.attendanceStatus !== "absent").length / records.length) * 100) : null,
        byRole: [...roles.entries()].map(([role, count]) => ({ role, label: ROLE_LABELS[role], count })).sort((a, b) => b.count - a.count),
      };
    });
  }
  return report;
}

/** Note an export in the audit log; the page builds the CSV from what it shows. */
export function recordReportExport(what: string, rows: number): void {
  assertCan("reports", "export");
  logAudit({ action: "export", resourceType: "Report", facilityId: null, summary: `Exported ${what} (${rows} rows)` });
}
