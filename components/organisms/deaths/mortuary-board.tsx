"use client";

import { useState } from "react";
import { Snowflake } from "lucide-react";
import { getMortuaryBoard, recordEmbalming, type AwaitingRow, type MortuaryRow } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import type { FacilityScope } from "@/lib/types";
import { formatNaira } from "@/lib/utils/money";
import { formatDate, formatDateTime } from "@/lib/utils/time";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { RichText } from "@/components/ui/rich-text";
import { Skeleton } from "@/components/ui/skeleton";
import { ClearanceDialog } from "./clearance-dialog";
import { ReceiveBodyDialog } from "./receive-body-dialog";
import { ReleaseBodyDialog } from "./release-body-dialog";

interface KeptProps {
  row: MortuaryRow;
  canUpdate: boolean;
  canRelease: boolean;
  onClear: () => void;
  onRelease: () => void;
  onError: (message: string) => void;
}

/** One body in the cold room, with what can be done next. */
function KeptCard({ row, canUpdate, canRelease, onClear, onRelease, onError }: KeptProps) {
  const c = row.mortuaryCase;
  function embalm() {
    try {
      recordEmbalming(c.id);
    } catch (e) {
      onError((e as Error).message);
    }
  }
  return (
    <Card className="gap-2 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-semibold">{row.patientName}</p>
        <span className="ml-auto font-mono text-xs text-muted-foreground">
          {c.tagNumber} · space {c.space}
        </span>
      </div>
      <p className="text-xs text-muted-foreground">
        Died {formatDateTime(row.diedAt)} · {row.cause} · {row.days} day(s) here
      </p>
      <div className="flex flex-wrap gap-1.5">
        {c.coronerHold && !c.policeClearance && <StatusBadge tone="danger">Coroner case: waiting for police</StatusBadge>}
        {c.policeClearance && <StatusBadge tone="ok">Police cleared ({c.policeClearance.reference})</StatusBadge>}
        {c.embalmedAt && <StatusBadge tone="info">Embalmed {formatDate(c.embalmedAt)}</StatusBadge>}
        {row.unpaidKobo > 0 && <StatusBadge tone="warn">Bill unpaid: {formatNaira(row.unpaidKobo)}</StatusBadge>}
      </div>
      {/* The property list may be formatted (for example a bulleted list), so it uses RichText inside a div */}
      <div className="text-xs text-muted-foreground">
        <span className="font-medium">Property:</span>
        <RichText value={c.property} />
      </div>
      <div className="flex flex-wrap justify-end gap-2 pt-1">
        {canUpdate && c.coronerHold && !c.policeClearance && (
          <Button variant="outline" size="sm" onClick={onClear}>
            Police clearance
          </Button>
        )}
        {canUpdate && !c.embalmedAt && (
          <Button variant="outline" size="sm" onClick={embalm}>
            Record embalming
          </Button>
        )}
        {canRelease && (
          <Button size="sm" disabled={!!row.releaseBlock} title={row.releaseBlock} onClick={onRelease} aria-label={`Release ${row.patientName}`}>
            Release
          </Button>
        )}
      </div>
    </Card>
  );
}

/** The mortuary: bodies to receive, bodies kept (by space), and recent releases. */
export function MortuaryBoard({ scope, canCreate, canUpdate, canRelease }: { scope: FacilityScope; canCreate: boolean; canUpdate: boolean; canRelease: boolean }) {
  const { data, error } = useData(() => getMortuaryBoard(scope), [scope]);
  const [receiving, setReceiving] = useState<AwaitingRow | null>(null);
  const [clearing, setClearing] = useState<MortuaryRow | null>(null);
  const [releasing, setReleasing] = useState<MortuaryRow | null>(null);
  const [message, setMessage] = useState("");
  if (error) return <ErrorState error={error} />;
  if (!data) return <Skeleton className="h-40" aria-busy="true" />;

  const spaces = data.spaces.map((s) => `${s.used} of ${s.total} cold room spaces in use`).join(" · ");
  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">{spaces || "No mortuary at this facility. Bodies go to the main hospital."}</p>
      {message && (
        <Alert variant="destructive">
          <AlertDescription>{message}</AlertDescription>
        </Alert>
      )}

      <section aria-labelledby="mrt-awaiting" className="space-y-2">
        <h2 id="mrt-awaiting" className="text-base font-semibold">
          To receive ({data.awaiting.length})
        </h2>
        {data.awaiting.length === 0 ? (
          <p className="text-sm text-muted-foreground">No bodies waiting to come in.</p>
        ) : (
          <ul className="space-y-2">
            {data.awaiting.map((a) => (
              <li key={a.death.id}>
                <Card className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{a.patientName}</p>
                    <p className="text-xs text-muted-foreground">
                      Died {formatDateTime(a.death.diedAt)} · {a.cause} · {a.death.certificateNumber}
                    </p>
                  </div>
                  {a.death.coronerCase && <StatusBadge tone="danger">Coroner case</StatusBadge>}
                  {canCreate && (
                    <Button size="sm" onClick={() => setReceiving(a)} aria-label={`Receive ${a.patientName}`}>
                      Receive
                    </Button>
                  )}
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="mrt-kept" className="space-y-2">
        <h2 id="mrt-kept" className="text-base font-semibold">
          In the mortuary ({data.kept.length})
        </h2>
        {data.kept.length === 0 ? (
          <Card>
            <EmptyState icon={Snowflake} title="The cold room is empty" />
          </Card>
        ) : (
          <ul className="grid gap-3 lg:grid-cols-2">
            {data.kept.map((row) => (
              <li key={row.mortuaryCase.id}>
                <KeptCard row={row} canUpdate={canUpdate} canRelease={canRelease} onClear={() => setClearing(row)} onRelease={() => setReleasing(row)} onError={setMessage} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="mrt-released" className="space-y-2">
        <h2 id="mrt-released" className="text-base font-semibold">
          Released in the last 30 days
        </h2>
        {data.released.length === 0 ? (
          <p className="text-sm text-muted-foreground">None.</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {data.released.map((r) => (
              <li key={r.mortuaryCase.id} className="rounded-lg border px-3 py-2">
                <span className="font-medium">{r.patientName}</span>
                <span className="text-muted-foreground">
                  {" "}
                  · {r.mortuaryCase.tagNumber} · released {formatDate(r.mortuaryCase.release!.at)} to {r.mortuaryCase.release!.collectorName} ({r.mortuaryCase.release!.relationship})
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ReceiveBodyDialog row={receiving} onClose={() => setReceiving(null)} />
      <ClearanceDialog row={clearing} onClose={() => setClearing(null)} />
      <ReleaseBodyDialog row={releasing} onClose={() => setReleasing(null)} />
    </div>
  );
}
