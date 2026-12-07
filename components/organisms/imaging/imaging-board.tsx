"use client";

import { useState } from "react";
import { CheckCheck, FileText, ScanLine, ShieldAlert, Stamp } from "lucide-react";
import { acquireImagingStudy, getFacility, getImagingWorklist, signOffBlockReason, type ImagingStep, type ImagingWorkItem } from "@/lib/data";
import { useData, useSession } from "@/lib/hooks/use-data";
import { can } from "@/lib/permissions";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { PageHeader } from "@/components/molecules/page-header";
import { BOARD_TAB, TabCount } from "@/components/molecules/tab-count";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ImagingRow } from "./imaging-row";
import { ImagingSignOffDialog, ReportDialog } from "./report-dialogs";

const STEPS: { step: ImagingStep; label: string; empty: string; icon: typeof ScanLine }[] = [
  { step: "scan", label: "To scan", empty: "No patients waiting for a scan", icon: ScanLine },
  { step: "report", label: "To report", empty: "No studies waiting for a report", icon: FileText },
  { step: "authorise", label: "To sign off", empty: "No reports waiting for sign-off", icon: Stamp },
  { step: "done", label: "Signed off today", empty: "Nothing signed off yet today", icon: CheckCheck },
];

/**
 * Imaging work list: scan the patient (the study gets its DICOM UID, ready
 * for a PACS later) → write the report → sign it off → it shows on the chart.
 */
export function ImagingBoard() {
  const { user, session } = useSession();
  const scope = session?.activeFacility ?? "all";
  const { data: items, error } = useData(() => getImagingWorklist({ scope }), [scope]);
  const [reporting, setReporting] = useState<ImagingWorkItem | null>(null);
  const [signing, setSigning] = useState<ImagingWorkItem | null>(null);
  const [actionError, setActionError] = useState<Error | null>(null);
  if (!user) return null;

  const canWork = can(user.role, "imaging", "update");
  const canSign = can(user.role, "imaging", "approve");
  const signOffBlocked = canSign ? signOffBlockReason(user, "imaging") : null;
  const where = scope !== "all" ? getFacility(scope).name : "all your facilities";

  const acquire = (item: ImagingWorkItem) => {
    try {
      acquireImagingStudy(item.request.id);
      setActionError(null);
    } catch (e) {
      setActionError(e as Error);
    }
  };

  function actionsFor(item: ImagingWorkItem) {
    switch (item.step) {
      case "scan":
        return canWork && <Button size="sm" onClick={() => acquire(item)}>Scan done</Button>;
      case "report":
        return canWork && <Button size="sm" onClick={() => setReporting(item)}>Write report</Button>;
      case "authorise":
        return canSign && !signOffBlocked && <Button size="sm" onClick={() => setSigning(item)}>Review and sign off</Button>;
      default:
        return <span className="text-xs text-muted-foreground">Signed off by {item.authorisedBy}</span>;
    }
  }

  return (
    <>
      <PageHeader title="Imaging" description={`X-ray, ultrasound, CT and MRI ordered at ${where}. Stat and urgent studies come first. Images will link to the PACS by their study UID.`} />
      {signOffBlocked && (
        <Alert className="mb-4 border-destructive/25 bg-destructive-tint text-destructive-foreground">
          <ShieldAlert aria-hidden />
          <AlertDescription className="text-destructive-foreground">{signOffBlocked}</AlertDescription>
        </Alert>
      )}
      {actionError && (
        <div className="mb-4">
          <ErrorState error={actionError} />
        </div>
      )}
      {error ? (
        <ErrorState error={error} />
      ) : !items ? (
        <ImagingSkeleton />
      ) : (
        <Tabs defaultValue="scan" className="gap-4">
          <div className="scroll-quiet -m-1 overflow-x-auto overflow-y-hidden p-1">
            <TabsList className="h-11 rounded-xl bg-card p-1 shadow-soft ring-1 ring-border">
              {STEPS.map((s) => (
                <TabsTrigger key={s.step} value={s.step} className={BOARD_TAB}>
                  {s.label} <TabCount n={items.filter((i) => i.step === s.step).length} />
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
          {STEPS.map((s) => {
            const rows = items.filter((i) => i.step === s.step);
            return (
              <TabsContent key={s.step} value={s.step}>
                <Card className="py-0 shadow-soft ring-border">
                  {rows.length === 0 ? (
                    <EmptyState icon={s.icon} title={s.empty} />
                  ) : (
                    <ul className="divide-y" aria-label={s.label}>
                      {rows.map((item) => (
                        <ImagingRow key={item.request.id} item={item} actions={actionsFor(item)} />
                      ))}
                    </ul>
                  )}
                </Card>
              </TabsContent>
            );
          })}
        </Tabs>
      )}
      <ReportDialog item={reporting} onClose={() => setReporting(null)} />
      <ImagingSignOffDialog item={signing} onClose={() => setSigning(null)} />
    </>
  );
}

export function ImagingSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading the imaging work list">
      <Skeleton className="h-11 w-full max-w-xl rounded-xl" />
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-24 rounded-xl" />
      ))}
    </div>
  );
}
