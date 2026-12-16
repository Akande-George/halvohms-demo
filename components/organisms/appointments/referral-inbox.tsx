"use client";

import Link from "next/link";
import { Inbox } from "lucide-react";
import { acceptReferral, type ReferralRow } from "@/lib/data";
import { formatDateTime } from "@/lib/utils/time";
import { StatusBadge } from "@/components/atoms/status-badge";
import { PanelCard } from "@/components/molecules/panel-card";
import { Button } from "@/components/ui/button";
import { RichText } from "@/components/ui/rich-text";

const PRIORITY = {
  routine: { label: "Routine", tone: "neutral" },
  urgent: { label: "Urgent", tone: "warn" },
  stat: { label: "Immediately", tone: "danger" },
} as const;

/** Patients other facilities in the group have referred here, waiting to be booked. */
export function ReferralInbox({ rows, canBook, onBook }: { rows: ReferralRow[]; canBook: boolean; onBook: (row: ReferralRow) => void }) {
  if (rows.length === 0) return null;
  return (
    <PanelCard title="Referrals waiting" description="Sent from other facilities in the group" className="mb-5">
      <ul className="divide-y border-t">
        {rows.map((row) => {
          const p = PRIORITY[row.referral.priority];
          return (
            <li key={row.referral.id} className="flex flex-wrap items-start gap-3 px-5 py-3.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-info-tint text-info-foreground">
                <Inbox aria-hidden className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 text-sm">
                  <Link href={`/patients/${row.patient.id}`} className="font-semibold hover:text-primary">
                    {row.patient.name}
                  </Link>
                  <StatusBadge tone={p.tone}>{p.label}</StatusBadge>
                </p>
                {/* The referral reason may be formatted, so it is shown with RichText (a div, not a p) */}
                <RichText value={row.referral.clinicalNote} className="mt-0.5 text-sm text-foreground" />
                <p className="mt-0.5 text-xs text-muted-foreground">
                  From {row.referredBy}, {row.fromFacility} · {formatDateTime(row.referral.requestedAt)}
                </p>
              </div>
              {canBook && (
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => onBook(row)}>
                    Book
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => acceptReferral(row.referral.id)}>
                    Mark received
                  </Button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </PanelCard>
  );
}
