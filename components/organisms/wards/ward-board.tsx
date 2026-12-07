"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  BedDouble,
  BedSingle,
  Hospital,
  Sparkles,
  ClipboardPen,
} from "lucide-react";
import { getFacility, getWardOverview, type WardOverview } from "@/lib/data";
import { useData, useSession } from "@/lib/hooks/use-data";
import { can } from "@/lib/permissions";
import { formatNairaWhole } from "@/lib/utils/money";
import { StatusBadge } from "@/components/atoms/status-badge";
import { BedTile } from "@/components/molecules/bed-tile";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { PageHeader } from "@/components/molecules/page-header";
import { StatTile } from "@/components/molecules/stat-tile";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { AdmitDialog, type AdmitTarget } from "./admit-dialog";

const GENDER: Record<string, string> = {
  male: "Male",
  female: "Female",
  mixed: "Mixed",
};

/**
 * The bed map: every ward with its beds. Occupied beds show the patient,
 * the day of their stay and doses due; free beds can be used to admit.
 */
export function WardBoard() {
  const router = useRouter();
  const { user, session } = useSession();
  const scope = session?.activeFacility ?? "all";
  const { data: wards, error } = useData(() => getWardOverview(scope), [scope]);
  const [admit, setAdmit] = useState<AdmitTarget | null>(null);
  if (!user) return null;

  const canAdmit =
    can(user, "inpatient", "create") && can(user, "clinical-notes", "update");
  const where =
    scope !== "all" ? getFacility(scope).name : "all your facilities";
  const totals = (wards ?? []).reduce(
    (t, w) => ({
      beds: t.beds + w.beds.length,
      occupied: t.occupied + w.occupied,
      available: t.available + w.available,
      cleaning: t.cleaning + w.cleaning,
    }),
    { beds: 0, occupied: 0, available: 0, cleaning: 0 },
  );

  return (
    <>
      <PageHeader
        title="Wards and beds"
        description={`Bed map for ${where}. Open an occupied bed for the drug chart, nursing notes and discharge.`}
        actions={
          can(user, "clinical-notes", "view") && (
            <Button variant="outline" asChild>
              <Link href="/wards/round">
                <ClipboardPen aria-hidden /> Ward rounds
              </Link>
            </Button>
          )
        }
      />

      {error ? (
        <ErrorState error={error} />
      ) : !wards ? (
        <WardSkeleton />
      ) : wards.length === 0 ? (
        <Card className="shadow-soft ring-border">
          <EmptyState icon={BedDouble} title="No wards here">
            This facility has no inpatient wards set up.
          </EmptyState>
        </Card>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatTile
              icon={BedDouble}
              tone="brand"
              label="Beds occupied"
              value={`${totals.occupied} of ${totals.beds}`}
              hint={`${totals.beds ? Math.round((totals.occupied / totals.beds) * 100) : 0}% occupancy`}
            />
            <StatTile
              icon={BedSingle}
              tone="ok"
              label="Free beds"
              value={String(totals.available)}
              index={1}
            />
            <StatTile
              icon={Sparkles}
              tone="info"
              label="Being cleaned"
              value={String(totals.cleaning)}
              index={2}
            />
            <StatTile
              icon={Hospital}
              tone="violet"
              label="Wards"
              value={String(wards.length)}
              index={3}
            />
          </div>
          {wards.map((w) => (
            <WardCard
              key={w.ward.id}
              w={w}
              showFacility={scope === "all"}
              onAdmit={canAdmit ? (target) => setAdmit(target) : undefined}
            />
          ))}
        </div>
      )}

      <AdmitDialog
        target={admit}
        onClose={() => setAdmit(null)}
        onAdmitted={(id) => router.push(`/wards/${id}`)}
      />
    </>
  );
}

function WardCard({
  w,
  showFacility,
  onAdmit,
}: {
  w: WardOverview;
  showFacility: boolean;
  onAdmit?: (target: AdmitTarget) => void;
}) {
  const pct = w.beds.length
    ? Math.round((w.occupied / w.beds.length) * 100)
    : 0;
  return (
    <section
      aria-labelledby={`ward-${w.ward.id}`}
      className="rounded-2xl bg-card p-4 shadow-soft ring-1 ring-border sm:p-5"
    >
      <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id={`ward-${w.ward.id}`} className="text-base font-semibold">
            {w.ward.name}
          </h2>
          <p className="text-xs text-muted-foreground">
            {showFacility && `${getFacility(w.ward.facilityId).name} · `}
            {w.departmentName} · {GENDER[w.ward.gender]} ·{" "}
            {formatNairaWhole(w.ward.dailyRateKobo)} a day
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="w-28" aria-hidden>
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div
                className={`h-full rounded-full ${pct >= 90 ? "bg-destructive" : pct >= 75 ? "bg-warning" : "bg-primary"}`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
          <StatusBadge
            tone={w.available === 0 ? "danger" : "neutral"}
            dot={false}
          >
            {w.occupied} of {w.beds.length} beds in use
          </StatusBadge>
        </div>
      </header>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        {w.beds.map((tile) => (
          <BedTile
            key={tile.bed.id}
            tile={tile}
            action={
              onAdmit &&
              (tile.bed.bedStatus === "available" ||
                tile.bed.bedStatus === "reserved") ? (
                <Button
                  size="sm"
                  variant="outline"
                  className="w-full bg-card"
                  onClick={() =>
                    onAdmit({ kind: "bed", bed: tile.bed, ward: w.ward })
                  }
                >
                  Admit
                </Button>
              ) : undefined
            }
          />
        ))}
      </div>
    </section>
  );
}

function WardSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading wards">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[104px] rounded-xl" />
        ))}
      </div>
      {[0, 1].map((i) => (
        <Skeleton key={i} className="h-56 rounded-2xl" />
      ))}
    </div>
  );
}
