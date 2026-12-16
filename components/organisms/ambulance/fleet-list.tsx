"use client";

import { useState } from "react";
import { setAmbulanceInService, type FleetRow } from "@/lib/data";
import { StatusBadge } from "@/components/atoms/status-badge";
import { ReasonDialog } from "@/components/organisms/reason-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { RichText } from "@/components/ui/rich-text";

const STATUS = { available: { label: "Available", tone: "ok" }, "on-call": { label: "On a call", tone: "info" }, "out-of-service": { label: "Off the road", tone: "warn" } } as const;

/** Every ambulance and where it is. The dispatcher can take one off the road or put it back. */
export function FleetList({ fleet, canManage }: { fleet: FleetRow[]; canManage: boolean }) {
  const [offRoad, setOffRoad] = useState<string | null>(null);
  return (
    <>
      <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {fleet.map(({ ambulance: a, facilityName, tripReference }) => (
          <li key={a.id}>
            <Card className="gap-1.5 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold">{a.callSign}</p>
                <StatusBadge tone={STATUS[a.ambulanceStatus].tone}>{STATUS[a.ambulanceStatus].label}</StatusBadge>
              </div>
              <p className="text-xs text-muted-foreground">
                {a.type === "ALS" ? "Advanced life support" : "Basic life support"} · {a.plateNumber} · {facilityName}
              </p>
              {tripReference && <p className="text-xs text-muted-foreground">On {tripReference}</p>}
              {a.outOfServiceReason && <RichText value={a.outOfServiceReason} className="text-xs text-warning-foreground" />}
              {canManage && a.ambulanceStatus !== "on-call" && (
                <div className="flex justify-end pt-1">
                  {a.ambulanceStatus === "available" ? (
                    <Button variant="outline" size="sm" onClick={() => setOffRoad(a.id)}>
                      Take off the road
                    </Button>
                  ) : (
                    <Button variant="outline" size="sm" onClick={() => setAmbulanceInService(a.id, true)}>
                      Back in service
                    </Button>
                  )}
                </div>
              )}
            </Card>
          </li>
        ))}
      </ul>
      <ReasonDialog
        open={!!offRoad}
        title="Take this ambulance off the road?"
        description="It will not be offered for calls until you put it back in service."
        confirmLabel="Take off the road"
        placeholder="For example: tyre change, or oxygen cylinder being refilled"
        onConfirm={(reason) => {
          if (offRoad) setAmbulanceInService(offRoad, false, reason);
          setOffRoad(null);
        }}
        onClose={() => setOffRoad(null)}
      />
    </>
  );
}
