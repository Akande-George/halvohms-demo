"use client";

import { useState } from "react";
import Link from "next/link";
import { FilePlus2, FileText, ImageIcon, Paperclip, Printer, Stethoscope, Upload } from "lucide-react";
import { DOCUMENT_KIND_LABEL, markDocumentInError, type PatientChart, type ReportDraftInput } from "@/lib/data";
import type { DocumentReference } from "@/lib/types";
import { formatDate } from "@/lib/utils/time";
import { richTextToPlain } from "@/lib/utils/rich-text";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { ReasonDialog } from "@/components/organisms/reason-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { RichText } from "@/components/ui/rich-text";
import { MedicalReportDialog } from "./medical-report-dialog";
import { UploadDocumentDialog } from "./upload-document-dialog";

const kb = (bytes: number) => `${Math.max(1, Math.round(bytes / 1024))} KB`;

/** Letters, reports, sick notes and uploaded files. Opens each one in a dialog; text letters can be printed. */
export function DocumentsTab({ chart, canUpload, canWrite }: { chart: PatientChart; canUpload: boolean; canWrite: boolean }) {
  const [uploading, setUploading] = useState(false);
  const [writing, setWriting] = useState<ReportDraftInput["kind"] | null>(null);
  const [voiding, setVoiding] = useState<DocumentReference | null>(null);

  const actions = (canUpload || canWrite) && (
    <div className="mb-4 flex flex-wrap gap-2">
      {canUpload && (
        <Button variant="outline" onClick={() => setUploading(true)}>
          <Upload aria-hidden /> Upload a file
        </Button>
      )}
      {canWrite && (
        <>
          <Button variant="outline" onClick={() => setWriting("medical-report")}>
            <FilePlus2 aria-hidden /> Write a medical report
          </Button>
          <Button variant="outline" onClick={() => setWriting("sick-note")}>
            <Stethoscope aria-hidden /> Write a sick note
          </Button>
        </>
      )}
    </div>
  );

  return (
    <>
      {actions}
      {chart.documents.length === 0 ? (
        <Card className="shadow-soft ring-border">
          <EmptyState icon={FileText} title="No documents yet">
            Referral letters, discharge summaries, reports and uploaded scans appear here.
          </EmptyState>
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {chart.documents.map((doc) => {
            const file = doc.attachment;
            const isImage = file?.contentType.startsWith("image/");
            const Icon = file ? (isImage ? ImageIcon : Paperclip) : FileText;
            return (
              <Card key={doc.id} className="shadow-soft gap-3 p-4 ring-border">
                <div className="flex items-start gap-3">
                  {isImage ? (
                    // eslint-disable-next-line @next/next/no-img-element -- a data URL from the browser, not a static asset
                    <img src={file!.dataUrl} alt="" className="size-10 shrink-0 rounded-lg object-cover ring-1 ring-border" />
                  ) : (
                    <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent text-primary">
                      <Icon aria-hidden className="size-5" />
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">{doc.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {DOCUMENT_KIND_LABEL[doc.kind]} · {formatDate(doc.createdAt)}
                      {file && ` · ${kb(file.sizeBytes)}`}
                    </p>
                    <p className="text-xs text-muted-foreground">{chart.names[doc.createdBy] ?? ""}</p>
                    {/* A resident's discharge summary shows whether the attending has co-signed it */}
                    {doc.cosign && (
                      <StatusBadge tone={doc.cosign.status === "signed" ? "ok" : "warn"} className="mt-1">
                        {doc.cosign.status === "signed" ? "Co-signed" : "Awaiting co-signature"} by {chart.names[doc.cosign.supervisorId] ?? "the attending"}
                      </StatusBadge>
                    )}
                  </div>
                </div>
                {/* Short preview: plain words only, the full letter keeps its formatting below */}
                <p className="line-clamp-2 text-sm text-muted-foreground">{richTextToPlain(doc.body)}</p>
                <div className="flex flex-wrap gap-2">
                  <Dialog>
                    <DialogTrigger asChild>
                      <Button variant="outline" size="sm">
                        {file ? "Open" : "Read"}
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="max-h-[92dvh] overflow-y-auto rounded-2xl sm:max-w-2xl">
                      <DialogHeader>
                        <DialogTitle>{doc.title}</DialogTitle>
                        <DialogDescription>
                          {DOCUMENT_KIND_LABEL[doc.kind]} · {formatDate(doc.createdAt)} · {chart.names[doc.facilityId]}
                        </DialogDescription>
                      </DialogHeader>
                      {file &&
                        (isImage ? (
                          // eslint-disable-next-line @next/next/no-img-element -- a data URL from the browser
                          <img src={file.dataUrl} alt={doc.title} className="max-h-[60dvh] w-full rounded-lg object-contain ring-1 ring-border" />
                        ) : (
                          <object data={file.dataUrl} type={file.contentType} aria-label={doc.title} className="h-[60dvh] w-full rounded-lg ring-1 ring-border">
                            <a href={file.dataUrl} download={file.fileName} className="text-sm text-primary underline">
                              Download {file.fileName}
                            </a>
                          </object>
                        ))}
                      <RichText value={doc.body} className="text-sm leading-relaxed text-foreground" />
                    </DialogContent>
                  </Dialog>
                  {/* Not printable until the attending co-signs */}
                  {!file && doc.cosign?.status !== "pending" && (
                    <Button variant="ghost" size="sm" asChild>
                      <Link href={`/print/documents/${doc.id}`}>
                        <Printer aria-hidden /> Print
                      </Link>
                    </Button>
                  )}
                  {canUpload && (
                    <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => setVoiding(doc)}>
                      Filed in error
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
      <UploadDocumentDialog chart={chart} open={uploading} onClose={() => setUploading(false)} clinical={canWrite} />
      <MedicalReportDialog chart={chart} kind={writing} onClose={() => setWriting(null)} />
      <ReasonDialog
        open={!!voiding}
        title="Mark as filed in error?"
        description="The document is hidden from the record but kept, with your reason, for the audit trail."
        confirmLabel="Mark as filed in error"
        placeholder="Wrong patient, duplicate upload…"
        onConfirm={(reason) => {
          if (voiding) markDocumentInError(voiding.id, reason);
          setVoiding(null);
        }}
        onClose={() => setVoiding(null)}
      />
    </>
  );
}
