import { FileText } from "lucide-react";
import type { PatientChart } from "@/lib/data";
import { formatDate } from "@/lib/utils/time";
import { EmptyState } from "@/components/molecules/empty-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

const KIND: Record<string, string> = {
  "referral-letter": "Referral letter",
  "consent-form": "Consent form",
  "discharge-summary": "Discharge summary",
  scan: "Scanned document",
  other: "Document",
};

/** Letters, discharge summaries and consent forms. Opens each one in a dialog. */
export function DocumentsTab({ chart }: { chart: PatientChart }) {
  if (chart.documents.length === 0) {
    return (
      <Card className="shadow-soft ring-border">
        <EmptyState icon={FileText} title="No documents yet">
          Referral letters and discharge summaries appear here.
        </EmptyState>
      </Card>
    );
  }
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {chart.documents.map((doc) => (
        <Card key={doc.id} className="shadow-soft gap-3 p-4 ring-border">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent text-primary">
              <FileText aria-hidden className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">{doc.title}</p>
              <p className="text-xs text-muted-foreground">
                {KIND[doc.kind]} · {formatDate(doc.createdAt)}
              </p>
              <p className="text-xs text-muted-foreground">{chart.names[doc.createdBy] ?? ""}</p>
            </div>
          </div>
          <p className="line-clamp-2 text-sm text-muted-foreground">{doc.body}</p>
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm" className="self-start">
                Read
              </Button>
            </DialogTrigger>
            <DialogContent className="rounded-2xl sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>{doc.title}</DialogTitle>
                <DialogDescription>
                  {KIND[doc.kind]} · {formatDate(doc.createdAt)} · {chart.names[doc.facilityId]}
                </DialogDescription>
              </DialogHeader>
              <p className="text-sm leading-relaxed whitespace-pre-line text-foreground">{doc.body}</p>
            </DialogContent>
          </Dialog>
        </Card>
      ))}
    </div>
  );
}
