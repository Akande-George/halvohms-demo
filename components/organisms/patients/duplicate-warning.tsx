"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Users } from "lucide-react";
import { addPatientToFacility, canOpenPatient, getFacility, type DuplicateMatch } from "@/lib/data";
import { formatDate } from "@/lib/utils/time";
import { CodeChip } from "@/components/atoms/code-chip";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RichTextEditor } from "@/components/ui/rich-text-editor";

/**
 * Master patient index warning: "This person may already be registered".
 * Offers to open the existing record (or add them to this facility) instead
 * of creating a second record. Registering anyway needs a reason, which is logged.
 */
export function DuplicateWarning({
  matches,
  facilityId,
  reason,
  onReasonChange,
  reasonError,
}: {
  matches: DuplicateMatch[];
  facilityId: string | null;
  reason: string;
  onReasonChange: (reason: string) => void;
  reasonError?: string;
}) {
  const router = useRouter();
  if (matches.length === 0) return null;
  return (
    <Alert className="border-warning/40 bg-warning-tint text-warning-foreground" role="status">
      <Users aria-hidden />
      <AlertTitle>This person may already be registered</AlertTitle>
      <AlertDescription className="text-warning-foreground">
        <p>One person should have one MPI id across the group. Check these records with the patient first.</p>
        <ul className="mt-3 w-full space-y-2">
          {matches.slice(0, 3).map((m) => {
            const here = facilityId !== null && m.facilityIds.includes(facilityId);
            const open = canOpenPatient(m.patientId);
            return (
              <li key={m.patientId} className="flex flex-wrap items-center gap-3 rounded-lg border border-warning/30 bg-card p-3 text-foreground">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{m.name}</p>
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                    <CodeChip>{m.mpiId}</CodeChip> Born {formatDate(m.birthDate)} · phone ending {m.phoneEnding}
                  </p>
                  <p className="mt-1 text-xs text-warning-foreground">{m.reasons.join(" · ")}</p>
                </div>
                {open ? (
                  <Button size="sm" variant="outline" asChild>
                    <Link href={`/patients/${m.patientId}`}>
                      Open record <ArrowRight aria-hidden />
                    </Link>
                  </Button>
                ) : (
                  facilityId &&
                  !here && (
                    <Button
                      size="sm"
                      variant="outline"
                      type="button"
                      onClick={() => {
                        addPatientToFacility(m.patientId, facilityId);
                        router.push(`/patients/${m.patientId}`);
                      }}
                    >
                      Register at {getFacility(facilityId).name}
                    </Button>
                  )
                )}
              </li>
            );
          })}
        </ul>
        <div className="mt-3 w-full space-y-1.5">
          <Label htmlFor="duplicate-reason" className="text-foreground">
            Different person? Say why before registering
          </Label>
          <RichTextEditor
            id="duplicate-reason"
            value={reason}
            onValueChange={(v) => onReasonChange(v)}
            placeholder="For example: twin sister, confirmed different NIN and phone number"
            aria-invalid={Boolean(reasonError) || undefined}
            className="min-h-16 text-foreground"
          />
          {reasonError && <p className="text-xs font-medium text-destructive-foreground">{reasonError}</p>}
        </div>
      </AlertDescription>
    </Alert>
  );
}
