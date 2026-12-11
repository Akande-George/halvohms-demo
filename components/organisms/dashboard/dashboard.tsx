"use client";

import type { ReactNode } from "react";
import { getDashboardStats, getFacility } from "@/lib/data";
import { LEVEL_TRY, ROLE_TRY } from "@/lib/demo-roles";
import { useData, useSession } from "@/lib/hooks/use-data";
import type { FacilityScope, RoleId } from "@/lib/types";
import { formatDayMonthYear, formatWeekday, lagosHour } from "@/lib/utils/time";
import { ErrorState } from "@/components/molecules/error-state";
import { GreetingHeader } from "@/components/molecules/greeting-header";
import { StatTile } from "@/components/molecules/stat-tile";
import { Skeleton } from "@/components/ui/skeleton";
import { tilesFor } from "@/lib/dashboard-tiles";
import { ComparisonTable } from "./comparison-table";
import { QuickActionsPanel } from "./quick-actions-panel";
import { CountersignPanel } from "./panels-deaths";
import { InjectionsPanel } from "./panels-injections";
import { BalancesPanel, ClaimsPanel, LeavePanel, LicencePanel, LowStockPanel, PreAuthPanel } from "./panels-office";
import { QualityCasesPanel, QualityMeasuresPanel } from "./panels-quality";
import { AmbulancePanel, MortuaryPanel } from "./panels-ambulance";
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
      return [<QueuePanel key="q" scope={scope} />, <InjectionsPanel key="inj" scope={scope} />, <InpatientsPanel key="ip" scope={scope} />];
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
    case "administrator":
      return [<LicencePanel key="lic" scope={scope} />];
    case "hr-officer":
      return [<LicencePanel key="lic" scope={scope} />, <LeavePanel key="leave" scope={scope} />];
    case "hmo-rep":
      return [<PreAuthPanel key="pa" scope={scope} />, <ClaimsPanel key="cs" scope={scope} status="submitted" title="Claims to review" />];
    case "store-officer":
      return [<LowStockPanel key="stock" scope={scope} />];
    case "theatre-coordinator":
      return [<TheatrePanel key="t" scope={scope} />, <InpatientsPanel key="ip" scope={scope} />];
    case "catering-officer":
      return [];
    case "mortuary-attendant":
      return [<MortuaryPanel key="mrt" scope={scope} />];
    case "dispatcher":
    case "paramedic":
    case "emt":
    case "ambulance-driver":
      return [<AmbulancePanel key="amb" scope={scope} />];
    case "quality-officer":
      return [<QualityMeasuresPanel key="qm" scope={scope} />, <QualityCasesPanel key="qc" scope={scope} />];
    default:
      return [];
  }
}

function greeting(): string {
  const hour = lagosHour();
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

function TilesSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4" aria-busy="true" aria-label="Loading">
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} className="h-[104px] rounded-xl" />
      ))}
    </div>
  );
}

/**
 * The home page for every role: greeting, headline numbers, then the main
 * work list beside quick actions, then the other lists.
 */
export function Dashboard() {
  const { user, session } = useSession();
  const scope = session?.activeFacility ?? "all";
  const { data: stats, error } = useData(() => getDashboardStats(scope), [scope]);
  if (!user || !session) return null;

  const where = scope === "all" ? "All facilities" : getFacility(scope).name;
  const name = user.role === "doctor" || user.role === "specialist" ? `Dr ${user.name.family}` : user.name.given;
  const panels = panelsFor(user.role, scope);
  // The Medical Director also sees the death certificates waiting for them
  if (user.medicalDirectorOf) panels.splice(1, 0, <CountersignPanel key="md" scope={scope} facilityId={user.medicalDirectorOf} />);
  const [main, ...rest] = panels;

  return (
    <>
      <GreetingHeader
        greeting={greeting()}
        name={name}
        subtitle={(user.accessLevel && LEVEL_TRY[`${user.role}:${user.accessLevel}`]) || ROLE_TRY[user.role]}
        weekday={formatWeekday()}
        date={formatDayMonthYear()}
        extra={<p className="mt-1 text-xs text-muted-foreground">{where}</p>}
      />
      {error ? (
        <ErrorState error={error} />
      ) : !stats ? (
        <TilesSkeleton />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:gap-4 xl:grid-cols-4">
          {tilesFor(user.role, stats).map((tile, i) => (
            <StatTile key={tile.label} {...tile} index={i} />
          ))}
        </div>
      )}
      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        {main && <div className="grid lg:col-span-2">{main}</div>}
        <QuickActionsPanel role={user.role} level={user.accessLevel} medicalDirector={!!user.medicalDirectorOf} />
      </div>
      {rest.length > 0 && <div className="mt-4 grid gap-4 lg:grid-cols-2">{rest}</div>}
    </>
  );
}
