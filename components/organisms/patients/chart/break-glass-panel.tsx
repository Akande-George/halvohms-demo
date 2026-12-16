"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { LockKeyhole, Siren } from "lucide-react";
import { breakGlass, breakGlassSchema } from "@/lib/data";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { RichTextEditor } from "@/components/ui/rich-text-editor";

/**
 * Shown when a patient is not registered at the user's facility.
 * Clinicians can open the record in an emergency ("break glass"): they must
 * give a reason, access lasts 4 hours, and it is flagged in the audit log.
 */
export function BreakGlassPanel({ patientId, allowed }: { patientId: string; allowed: boolean }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();

  function submit(event: FormEvent) {
    event.preventDefault();
    const result = breakGlassSchema.safeParse({ reason });
    if (!result.success) {
      setError(result.error.issues[0].message);
      return;
    }
    try {
      // The chart re-reads the data and opens straight away
      breakGlass(patientId, result.data.reason);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <Card className="shadow-soft mx-auto mt-6 max-w-xl gap-4 p-6 ring-border">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-destructive-tint text-destructive-foreground">
          <LockKeyhole aria-hidden className="size-5" />
        </span>
        <div>
          <h1 className="text-lg font-semibold tracking-tight">This patient is not registered at your facility</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Their record belongs to another facility in the group. Under minimum-access rules you can only see patients at your own facilities.
          </p>
        </div>
      </div>
      {allowed ? (
        <form onSubmit={submit} noValidate className="space-y-3 rounded-xl border border-destructive/25 bg-destructive-tint/50 p-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-destructive-foreground">
            <Siren aria-hidden className="size-4" /> Emergency access (break glass)
          </p>
          <p className="text-sm text-foreground">
            Use this only when the patient needs care now. Access lasts 4 hours, your name and reason are logged, and the records officer reviews every use.
          </p>
          <div className="space-y-1.5">
            <Label htmlFor="break-glass-reason">Why do you need this record now?</Label>
            <RichTextEditor
              id="break-glass-reason"
              value={reason}
              onValueChange={(v) => {
                setReason(v);
                setError(undefined);
              }}
              placeholder="For example: brought in unconscious to A&E, need allergy and medication history"
              aria-invalid={Boolean(error) || undefined}
              aria-describedby={error ? "break-glass-error" : undefined}
            />
            {error && (
              <p id="break-glass-error" className="text-xs font-medium text-destructive-foreground">
                {error}
              </p>
            )}
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" asChild>
              <Link href="/patients">Cancel</Link>
            </Button>
            <Button type="submit" className="bg-destructive hover:bg-destructive/90">
              Open record in an emergency
            </Button>
          </div>
        </form>
      ) : (
        <p className="rounded-lg bg-muted px-4 py-3 text-sm text-muted-foreground">
          Your role cannot use emergency access. Ask the front desk to register the patient at your facility, or a doctor or nurse if this is an emergency.
        </p>
      )}
    </Card>
  );
}
