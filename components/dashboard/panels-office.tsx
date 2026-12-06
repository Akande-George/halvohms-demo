"use client";

/** Dashboard lists for management, finance, HR, stores and HMO roles. */
import type { FacilityScope } from "@/lib/types";
import {
  getClaims,
  getFacility,
  getFacilityComparison,
  getLeaveRequests,
  getLicenceAlerts,
  getOutstandingBalances,
  getPatientLabel,
  getPractitioner,
  getPreAuthorisations,
  getStockLevels,
  patientName,
  staffName,
} from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import { formatNairaWhole } from "@/lib/utils/money";
import { formatDate } from "@/lib/utils/time";
import { Badge, Code } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/states";
import { ListPanel } from "./list-panel";

const LIMIT = 6;

export function LicencePanel({ scope }: { scope: FacilityScope }) {
  const { data, error } = useData(() => getLicenceAlerts(scope), [scope]);
  const rows = data?.slice(0, LIMIT).map(({ practitioner: p, daysLeft, level }) => ({
    id: p.id,
    primary: <span className="font-medium">{staffName(p)}</span>,
    secondary: (
      <>
        {p.title} · {p.licence!.regulator} <Code>{p.licence!.number}</Code>
      </>
    ),
    aside: level === "expired" ? <Badge tone="danger">Expired {-daysLeft} days ago</Badge> : <Badge tone="warn">Expires in {daysLeft} days</Badge>,
  }));
  return <ListPanel title="Professional licences" description="MDCN, NMCN, PCN, MLSCN and RRBN renewals" rows={rows} error={error} empty="All licences are current" more={(data?.length ?? 0) - LIMIT} />;
}

export function LowStockPanel({ scope }: { scope: FacilityScope }) {
  const { data, error } = useData(() => getStockLevels({ scope, lowOnly: true }), [scope]);
  const rows = data?.slice(0, LIMIT).map((s) => ({
    id: `${s.facilityId}-${s.itemId}`,
    primary: <span className="font-medium">{s.name}</span>,
    secondary: (
      <>
        {/* In the group view the same item can be low in several places, so say where */}
        {scope === "all" && <Code>{getFacility(s.facilityId).code}</Code>} Reorder at {s.reorderLevel} {s.unit}
      </>
    ),
    aside: <Badge tone={s.quantity === 0 ? "danger" : "warn"}>{s.quantity === 0 ? "Out of stock" : `${s.quantity} left`}</Badge>,
  }));
  return <ListPanel title="Low stock" rows={rows} error={error} empty="Stock levels are fine" more={(data?.length ?? 0) - LIMIT} />;
}

export function BalancesPanel({ scope }: { scope: FacilityScope }) {
  const { data, error } = useData(() => getOutstandingBalances(scope), [scope]);
  const rows = data?.slice(0, LIMIT).map(({ patient, invoices, balanceKobo }) => ({
    id: patient.id,
    primary: <span className="font-medium">{patientName(patient)}</span>,
    secondary: `${invoices.length} unpaid invoice${invoices.length === 1 ? "" : "s"}`,
    aside: <span className="text-sm font-semibold text-ink">{formatNairaWhole(balanceKobo)}</span>,
  }));
  return <ListPanel title="Outstanding balances" description="Largest first" rows={rows} error={error} empty="No unpaid balances" more={(data?.length ?? 0) - LIMIT} />;
}

export function ClaimsPanel({ scope, status, title }: { scope: FacilityScope; status: "submitted" | "queried"; title: string }) {
  const { data, error } = useData(() => getClaims({ scope, status }), [scope, status]);
  const rows = data?.slice(0, LIMIT).map((c) => ({
    id: c.id,
    primary: (
      <span className="flex items-center gap-2">
        <Code>{c.claimNumber}</Code> <span className="font-medium">{getPatientLabel(c.patientId).name}</span>
      </span>
    ),
    secondary: c.history.at(-1)?.note ?? `Submitted ${formatDate(c.submittedAt)}`,
    aside: <span className="text-sm font-semibold">{formatNairaWhole(c.totalKobo)}</span>,
  }));
  return <ListPanel title={title} rows={rows} error={error} empty="No claims here" more={(data?.length ?? 0) - LIMIT} />;
}

export function PreAuthPanel({ scope }: { scope: FacilityScope }) {
  const { data, error } = useData(() => getPreAuthorisations({ scope, status: "requested" }), [scope]);
  const rows = data?.slice(0, LIMIT).map((p) => ({
    id: p.id,
    primary: <span className="font-medium">{p.services.map((s) => s.code.display).join(", ")}</span>,
    secondary: `${getPatientLabel(p.patientId).name} · ${p.diagnosis.map((d) => d.code).join(", ")}`,
    aside: <span className="text-sm font-semibold">{formatNairaWhole(p.totalKobo)}</span>,
  }));
  return <ListPanel title="Pre-authorisations to review" rows={rows} error={error} empty="Nothing waiting for approval" />;
}

export function LeavePanel({ scope }: { scope: FacilityScope }) {
  const { data, error } = useData(() => getLeaveRequests({ scope, status: "pending" }), [scope]);
  const rows = data?.slice(0, LIMIT).map((l) => ({
    id: l.id,
    primary: <span className="font-medium">{staffName(getPractitioner(l.practitionerId))}</span>,
    secondary: `${l.leaveType} leave, ${formatDate(l.startDate)} to ${formatDate(l.endDate)}`,
    aside: <Badge tone="warn">Pending</Badge>,
  }));
  return <ListPanel title="Leave requests" rows={rows} error={error} empty="No requests waiting" />;
}

/** Group roll-up: one row per facility. */
export function ComparisonPanel() {
  const { data, error } = useData(() => getFacilityComparison());
  return (
    <Card className="rise lg:col-span-2">
      <CardHeader title="Facilities side by side" description="Last 30 days, and right now" />
      {error ? (
        <div className="p-4">
          <ErrorState error={error} />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-sunken text-left text-xs text-ink-soft">
              <tr>
                {["Facility", "Patients", "Visits (30 days)", "Admitted", "Occupancy", "Collected (30 days)", "Owed by patients", "With HMOs"].map((h) => (
                  <th key={h} scope="col" className="px-4 py-2 font-medium whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data?.map((r) => (
                <tr key={r.facilityId}>
                  <th scope="row" className="px-4 py-2.5 text-left font-medium whitespace-nowrap">
                    {r.name} <Code>{r.code}</Code>
                  </th>
                  <td className="px-4 py-2.5">{r.patients}</td>
                  <td className="px-4 py-2.5">{r.visits30Days}</td>
                  <td className="px-4 py-2.5">{r.admitted}</td>
                  <td className="px-4 py-2.5">{r.occupancyPercent}%</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">{formatNairaWhole(r.revenue30DaysKobo)}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">{formatNairaWhole(r.outstandingKobo)}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">{formatNairaWhole(r.claimsAwaitingKobo)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
