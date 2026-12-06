"use client";

import type { ReactNode } from "react";
import { getDashboardStats, getFacility } from "@/lib/data";
import { ROLE_TRY } from "@/lib/demo-roles";
import { useData, useSession } from "@/lib/hooks/use-data";
import type { FacilityScope, RoleId } from "@/lib/types";
import { formatLongDate, lagosHour } from "@/lib/utils/time";
import { ErrorState } from "@/components/molecules/error-state";
import { PageHeader } from "@/components/molecules/page-header";
import { StatTile } from "@/components/molecules/stat-tile";
import { Skeleton } from "@/components/ui/skeleton";
import { tilesFor } from "@/lib/dashboard-tiles";
import { ComparisonTable } from "./comparison-table";
import { BalancesPanel, ClaimsPanel, LeavePanel, LicencePanel, LowStockPanel, PreAuthPanel } from "./panels-office";
import { InpatientsPanel, OrdersPanel, PrescriptionsPanel, QueuePanel, TheatrePanel } from "./panels-care";

/** The lists shown under the tiles, by role. */
function panelsFor(role: RoleId, scope: FacilityScope): ReactNode[] {
  switch (role) {
    case "group-super-admin":
      return [
        scope === "all" ? <ComparisonTable key="cmp" /> : <QueuePanel key="q" scope={scope} />,
        <ClaimsPanel key="cq" scope={scope} status="queried" title="Claims queried by HMOs" />,
        <LicencePanel key="lic" scope={scope} />,
        <LowStockPanel key="stock" scope={scope} />,
      ];
    case "facility-admin":
      return [<QueuePanel key="q" scope={scope} />, <ClaimsPanel key="cq" scope={scope} status="queried" title="Claims queried by HMOs" />, <LicencePanel key="lic" scope={scope} />, <LowStockPanel key="stock" scope={scope} />];
    case "doctor":
      return [<QueuePanel key="q" scope={scope} />, <OrdersPanel key="lab" scope={scope} category="laboratory" />];
    case "specialist":
      return [<QueuePanel key="q" scope={scope} />, <TheatrePanel key="t" scope={scope} />];
    case "nurse":
      return [<QueuePanel key="q" scope={scope} />, <InpatientsPanel key="ip" scope={scope} />];
    case "pharmacist":
      return [<PrescriptionsPanel key="rx" scope={scope} />, <LowStockPanel key="stock" scope={scope} />];
    case "lab-scientist":
      return [<OrdersPanel key="lab" scope={scope} category="laboratory" />];
    case "radiographer":
      return [<OrdersPanel key="img" scope={scope} category="imaging" />];
    case "front-desk":
      return [<QueuePanel key="q" scope={scope} />];
    case "cashier":
      return [<BalancesPanel key="bal" scope={scope} />];
    case "hr-officer":
      return [<LicencePanel key="lic" scope={scope} />, <LeavePanel key="leave" scope={scope} />];
    case "hmo-rep":
      return [<PreAuthPanel key="pa" scope={scope} />, <ClaimsPanel key="cs" scope={scope} status="submitted" title="Claims to review" />];
    case "store-officer":
      return [<LowStockPanel key="stock" scope={scope} />];
    case "theatre-coordinator":
      return [<TheatrePanel key="t" scope={scope} />, <InpatientsPanel key="ip" scope={scope} />];
    default:
      return [];
  }
}

function greeting(): string {
  const hour = lagosHour();
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

export function Dashboard() {
  const { user, session } = useSession();
  const scope = session?.activeFacility ?? "all";
  const { data: stats, error } = useData(() => getDashboardStats(scope), [scope]);
  if (!user || !session) return null;

  const where = scope === "all" ? "All facilities" : getFacility(scope).name;
  const name = user.role === "doctor" || user.role === "specialist" ? `Dr ${user.name.family}` : user.name.given;

  return (
    <>
      <PageHeader eyebrow={`${where} · ${formatLongDate()}`} title={`${greeting()}, ${name}`} description={ROLE_TRY[user.role]} />
      {error ? (
        <ErrorState error={error} />
      ) : !stats ? (
        <Skeleton className="h-28" />
      ) : (
        <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
          {tilesFor(user.role, stats).map((tile, i) => (
            <StatTile key={tile.label} {...tile} index={i} />
          ))}
        </div>
      )}
      <div className="mt-6 grid gap-4 lg:grid-cols-2">{panelsFor(user.role, scope)}</div>
    </>
  );
}
