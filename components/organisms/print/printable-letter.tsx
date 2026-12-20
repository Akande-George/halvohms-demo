"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Printer } from "lucide-react";
import { DOCUMENT_KIND_LABEL, getPrintableDocument } from "@/lib/data";
import { useData, useSession } from "@/lib/hooks/use-data";
import { formatDate } from "@/lib/utils/time";
import type { ReferralPrintInfo } from "@/lib/data";
import { ErrorState } from "@/components/molecules/error-state";
import { Brand } from "@/components/molecules/brand";
import { Button } from "@/components/ui/button";
import { RichText } from "@/components/ui/rich-text";
import { Skeleton } from "@/components/ui/skeleton";

/** A letter on the facility's letterhead, laid out for A4. The buttons do not print. */
export function PrintableLetter({ id }: { id: string }) {
  const router = useRouter();
  const { user } = useSession();
  const { data, error } = useData(() => (user ? getPrintableDocument(id) : null), [id, user?.id]);

  if (!user) {
    return (
      <main className="mx-auto max-w-xl p-8 text-center">
        <p className="mb-4">Sign in to the demo to print documents.</p>
        <Button asChild>
          <Link href="/">Go to the demo</Link>
        </Button>
      </main>
    );
  }
  if (error) {
    return (
      <main className="mx-auto max-w-2xl p-6">
        <ErrorState error={error} />
      </main>
    );
  }
  if (!data) {
    return (
      <main className="mx-auto max-w-[210mm] space-y-4 p-6" aria-busy="true" aria-label="Loading the document">
        <Skeleton className="h-24" />
        <Skeleton className="h-96" />
      </main>
    );
  }

  const { document: doc, facility, author } = data;
  return (
    <main className="mx-auto w-full max-w-[210mm] p-4 sm:p-8 print:max-w-none print:p-0">
      <div className="mb-6 flex flex-wrap gap-2 print:hidden">
        <Button variant="outline" onClick={() => router.back()}>
          <ArrowLeft aria-hidden /> Back
        </Button>
        <Button onClick={() => window.print()}>
          <Printer aria-hidden /> Print
        </Button>
      </div>
      <article className="rounded-2xl bg-card p-6 shadow-soft ring-1 ring-border sm:p-10 print:rounded-none print:p-0 print:shadow-none print:ring-0">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b pb-5">
          <div>
            <Brand />
            <h1 className="mt-3 text-lg font-bold">{facility.name}</h1>
            <p className="text-sm text-muted-foreground">
              {facility.address.line}, {facility.address.city}, {facility.address.state} · {facility.phone}
            </p>
            <p className="text-xs text-muted-foreground">
              Facility code {facility.code} · NHFR {facility.nhfrId}
            </p>
          </div>
          <p className="rounded-md border border-warning/60 bg-warning-tint px-2 py-1 text-xs font-semibold text-warning-foreground">Demo, fake data</p>
        </header>
        <div className="mt-5 grid gap-1 text-sm sm:grid-cols-2">
          <p>
            <span className="text-muted-foreground">Patient: </span>
            {data.patientName}
          </p>
          <p>
            <span className="text-muted-foreground">Date: </span>
            {formatDate(doc.createdAt)}
          </p>
          <p>
            <span className="text-muted-foreground">Group ID: </span>
            {data.patient.mpiId}
          </p>
          {data.mrn && (
            <p>
              <span className="text-muted-foreground">MRN: </span>
              {data.mrn}
            </p>
          )}
        </div>
        {data.referral && <ReferralBlock info={data.referral} />}
        <h2 className="mt-6 text-base font-semibold">{doc.title}</h2>
        {doc.title !== DOCUMENT_KIND_LABEL[doc.kind] && <p className="text-xs text-muted-foreground">{DOCUMENT_KIND_LABEL[doc.kind]}</p>}
        <RichText value={doc.body} className="mt-4 text-sm leading-relaxed" />
        {author && (
          <footer className="mt-12 text-sm">
            <div className="mb-1 h-10 w-56 border-b border-foreground/40" aria-hidden />
            <p className="font-medium">{author.name}</p>
            <p className="text-muted-foreground">{author.title}</p>
            {author.licence && <p className="text-muted-foreground">{author.licence}</p>}
          </footer>
        )}
      </article>
    </main>
  );
}

const PRIORITY_LABEL = { routine: "Routine", urgent: "Urgent", stat: "Immediately (stat)" } as const;

/** The "To" box of a referral letter: the receiving hospital, how soon, and why. */
function ReferralBlock({ info }: { info: ReferralPrintInfo }) {
  return (
    <section aria-label="Referral" className="mt-5 grid gap-4 rounded-xl border p-4 text-sm sm:grid-cols-[1fr_auto] print:break-inside-avoid">
      <div>
        <p className="text-xs font-medium text-muted-foreground uppercase">To</p>
        <p className="font-semibold">{info.to}</p>
        {info.toLines.map((line) => (
          <p key={line} className="text-muted-foreground">
            {line}
          </p>
        ))}
        {info.outsideGroup && <p className="mt-1 text-xs text-muted-foreground">Outside our group: please bring this letter with you.</p>}
      </div>
      <div className="sm:text-right">
        <p className="text-xs font-medium text-muted-foreground uppercase">How soon</p>
        <p className={info.priority === "routine" ? "font-medium" : "font-bold text-destructive-foreground"}>{PRIORITY_LABEL[info.priority]}</p>
      </div>
      {info.reason && (
        <div className="sm:col-span-2">
          <p className="text-xs font-medium text-muted-foreground uppercase">Reason for referral</p>
          <RichText value={info.reason} />
        </div>
      )}
    </section>
  );
}
