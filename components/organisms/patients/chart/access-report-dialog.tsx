"use client";

import { useState } from "react";
import { FileDown } from "lucide-react";
import { getDataSubjectAccessReport, type DataSubjectAccessReport } from "@/lib/data";
import { formatDateTime } from "@/lib/utils/time";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/**
 * "What do you hold about me?" The patient's right of access under the Nigeria
 * Data Protection Act 2023. Producing the report is itself logged as an export.
 */
export function AccessReportDialog({ patientId }: { patientId: string }) {
  const [report, setReport] = useState<DataSubjectAccessReport | null>(null);
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setReport(getDataSubjectAccessReport(patientId))}>
        <FileDown aria-hidden /> Patient access report
      </Button>
      <Dialog open={report !== null} onOpenChange={(open) => !open && setReport(null)}>
        {report && (
          <DialogContent className="max-h-[85svh] overflow-y-auto rounded-2xl sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Data held about this patient</DialogTitle>
              <DialogDescription>Produced {formatDateTime(report.generatedAt)}. This report has been recorded in the audit log.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 text-sm">
              <section>
                <h3 className="font-semibold">Records we hold</h3>
                <ul className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-1 text-muted-foreground">
                  {Object.entries(report.recordCounts).map(([label, n]) => (
                    <li key={label} className="flex justify-between gap-2">
                      <span>{label}</span> <span className="font-medium text-foreground tabular-nums">{n}</span>
                    </li>
                  ))}
                </ul>
              </section>
              <section>
                <h3 className="font-semibold">Where they are registered</h3>
                <p className="mt-1 text-muted-foreground">{report.facilityNames.join(", ")}</p>
              </section>
              <section>
                <h3 className="font-semibold">Who we share data with outside the group</h3>
                <p className="mt-1 text-muted-foreground">{report.sharedWith.length > 0 ? report.sharedWith.map((p) => p.name).join(", ") : "No one"}</p>
              </section>
              <section>
                <h3 className="font-semibold">Times the record was opened or changed</h3>
                <p className="mt-1 text-muted-foreground">{report.accessLog.length} entries in the audit log, listed on the Privacy tab.</p>
              </section>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}
