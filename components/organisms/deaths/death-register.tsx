"use client";

import { useState } from "react";
import Link from "next/link";
import { countersignDeath, getDeathRegister, MANNER_LABEL, PLACE_LABEL, underlyingCause, type DeathRow } from "@/lib/data";
import { useData, useSession } from "@/lib/hooks/use-data";
import type { FacilityScope } from "@/lib/types";
import { formatDateTime } from "@/lib/utils/time";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/** Where the body is now, in words. */
const WHERE: Record<DeathRow["mortuaryStatus"], string> = {
  "awaiting-admission": "Waiting for the mortuary",
  "in-mortuary": "In the mortuary",
  released: "Released to family",
  "no-mortuary": "Sent to the main hospital",
};

/**
 * Every certified death, newest first, with the certificate number and cause.
 * The Medical Director countersigns the certificates from their facility here.
 */
export function DeathRegister({ scope }: { scope: FacilityScope }) {
  const { user } = useSession();
  const { data, error } = useData(() => getDeathRegister(scope), [scope]);
  const [message, setMessage] = useState("");
  if (error) return <ErrorState error={error} />;
  if (!data) return <Skeleton className="h-40" aria-busy="true" />;
  if (data.length === 0)
    return (
      <Card>
        <EmptyState title="No deaths recorded" />
      </Card>
    );
  function countersign(id: string) {
    try {
      countersignDeath(id);
      setMessage("");
    } catch (e) {
      setMessage((e as Error).message);
    }
  }
  return (
    <ul className="space-y-2">
      {message && (
        <li>
          <Alert variant="destructive">
            <AlertDescription>{message}</AlertDescription>
          </Alert>
        </li>
      )}
      {data.map((r) => (
        <li key={r.record.id}>
          <Card className="gap-1.5 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Link href={`/patients/${r.record.patientId}`} className="font-semibold hover:text-primary">
                {r.patientName}
              </Link>
              {r.record.coronerCase && <StatusBadge tone="danger">Coroner case</StatusBadge>}
              <StatusBadge tone="neutral" dot={false}>
                {WHERE[r.mortuaryStatus]}
              </StatusBadge>
              <span className="ml-auto font-mono text-xs text-muted-foreground">{r.record.certificateNumber}</span>
            </div>
            <p className="text-sm">
              {underlyingCause(r.record)} <span className="text-muted-foreground">({r.record.causeChain.map((c) => c.code).join(" ← ")})</span>
            </p>
            <p className="text-xs text-muted-foreground">
              Died {formatDateTime(r.record.diedAt)} · {PLACE_LABEL[r.record.place]} · {MANNER_LABEL[r.record.manner]} · certified by {r.certifiedBy} · {r.facilityName}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {r.countersignedBy ? (
                <span className="text-xs text-muted-foreground">Countersigned by {r.countersignedBy}</span>
              ) : (
                <StatusBadge tone="warn">Waiting for the Medical Director to countersign</StatusBadge>
              )}
              {!r.countersignedBy && user?.medicalDirectorOf === r.record.facilityId && (
                <Button size="sm" className="ml-auto" onClick={() => countersign(r.record.id)} aria-label={`Countersign the certificate for ${r.patientName}`}>
                  Countersign
                </Button>
              )}
            </div>
          </Card>
        </li>
      ))}
    </ul>
  );
}
