"use client";

import { useState } from "react";
import Link from "next/link";
import { FileSignature, Scissors, Signature } from "lucide-react";
import { cosignDocument, cosignOperation, getCosignQueue, type CosignItem } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import { formatDateTime, lagosDate } from "@/lib/utils/time";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { PageHeader } from "@/components/molecules/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Work by the residents you supervise that waits for your co-signature:
 * discharge summaries (printable once signed) and operations a resident
 * leads (can start once signed). Only your own residents' work is listed.
 */
export function CosignList() {
  const { data: items, error } = useData(() => getCosignQueue());
  const [actionError, setActionError] = useState<Error | null>(null);

  function sign(item: CosignItem) {
    try {
      setActionError(null);
      if (item.kind === "operation") cosignOperation(item.id);
      else cosignDocument(item.id);
    } catch (e) {
      setActionError(e as Error);
    }
  }

  const shownError = error ?? actionError;
  return (
    <>
      <PageHeader title="To co-sign" description="Work by the residents you supervise. Read it, then co-sign. Signing is recorded in the audit log." />
      {shownError && (
        <div className="mb-4">
          <ErrorState error={shownError} />
        </div>
      )}
      {!items && !error && (
        <div className="space-y-3">
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </div>
      )}
      {items?.length === 0 && (
        <Card>
          <EmptyState icon={Signature} title="Nothing waiting for you">
            When a resident you supervise writes a discharge summary or leads an operation, it appears here.
          </EmptyState>
        </Card>
      )}
      <ul className="space-y-3">
        {items?.map((item) => {
          const Icon = item.kind === "operation" ? Scissors : FileSignature;
          return (
            <li key={item.id}>
              <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent text-primary">
                  <Icon aria-hidden className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-foreground">
                    {item.title} · {item.patientName}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {item.kind === "operation" ? `Led by ${item.residentName}, planned for ${formatDateTime(item.at)}` : `Written by ${item.residentName}, ${formatDateTime(item.at)}`}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" asChild>
                    <Link href={item.kind === "operation" ? `/theatre?date=${lagosDate(item.at)}` : `/patients/${item.patientId}?tab=documents`}>Read</Link>
                  </Button>
                  <Button size="sm" onClick={() => sign(item)}>
                    Co-sign
                  </Button>
                </div>
              </Card>
            </li>
          );
        })}
      </ul>
    </>
  );
}
