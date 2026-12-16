"use client";

import { useState } from "react";
import { OctagonX, TriangleAlert } from "lucide-react";
import { removeShift, SHIFT_HOURS, type RosterConflict } from "@/lib/data";
import type { Shift } from "@/lib/types";
import { formatDate, lagosDate } from "@/lib/utils/time";
import { richTextToPlain } from "@/lib/utils/rich-text";
import { InfoList } from "@/components/molecules/info-list";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export interface ShiftInfo {
  shift: Shift;
  name: string;
  departmentName: string;
  conflicts: RosterConflict[];
}

/** One shift: when, where, any problems, and (for editors) remove it. */
export function ShiftInfoDialog({ info, canEdit, onClose }: { info: ShiftInfo | null; canEdit: boolean; onClose: () => void }) {
  const [error, setError] = useState("");
  const close = () => {
    setError("");
    onClose();
  };
  const shift = info?.shift;
  const hours = shift ? SHIFT_HOURS[shift.shiftType] : undefined;
  return (
    <Dialog open={!!info} onOpenChange={(o) => !o && close()}>
      <DialogContent className="rounded-2xl sm:max-w-md">
        {info && shift && hours && (
          <>
            <DialogHeader>
              <DialogTitle>
                {hours.label} shift, {formatDate(shift.date)}
              </DialogTitle>
              <DialogDescription>{info.name}</DialogDescription>
            </DialogHeader>
            <InfoList
              items={[
                { label: "Hours", value: `${hours.start} to ${hours.end}` },
                { label: "Department", value: info.departmentName },
                ...(shift.overrideReason ? [{ label: "Saved despite a warning", value: richTextToPlain(shift.overrideReason) }] : []),
                ...(shift.swapId ? [{ label: "How it was given", value: "Through an approved swap" }] : []),
              ]}
            />
            {info.conflicts.map((c, i) => (
              <p key={i} className={c.severity === "block" ? "flex items-start gap-2 rounded-lg bg-destructive-tint px-3 py-2 text-sm text-destructive-foreground" : "flex items-start gap-2 rounded-lg bg-warning-tint px-3 py-2 text-sm text-warning-foreground"}>
                {c.severity === "block" ? <OctagonX aria-hidden className="mt-0.5 size-4 shrink-0" /> : <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />}
                {c.message}
              </p>
            ))}
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={close}>
                Close
              </Button>
              {canEdit && shift.date >= lagosDate() && (
                <Button
                  type="button"
                  className="bg-destructive text-white hover:bg-destructive/90"
                  onClick={() => {
                    try {
                      removeShift(shift.id);
                      close();
                    } catch (e) {
                      setError((e as Error).message);
                    }
                  }}
                >
                  Remove shift
                </Button>
              )}
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
