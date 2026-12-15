"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeftRight, TriangleAlert } from "lucide-react";
import { getSwapCard, respondToSwap, type SwapCardView } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import { formatDate, formatTime } from "@/lib/utils/time";
import { StatusBadge, type Tone } from "@/components/atoms/status-badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

const STATUS: Record<SwapCardView["status"], { label: string; tone: Tone }> = {
  pending: { label: "Pending", tone: "warn" },
  accepted: { label: "Accepted", tone: "info" },
  declined: { label: "Declined", tone: "danger" },
  approved: { label: "Approved", tone: "ok" },
  rejected: { label: "Not approved", tone: "danger" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

/** A shift swap request in the chat. It reads the live swap each time, so the status is never stale. */
export function SwapCard({ swapId, sent }: { swapId: string; sent: string }) {
  const { data: card } = useData(() => getSwapCard(swapId), [swapId]);
  const [error, setError] = useState("");

  function answer(accept: boolean) {
    try {
      respondToSwap(swapId, accept);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (!card) return <p className="text-xs text-muted-foreground">Shift swap request</p>;
  const status = STATUS[card.status];
  return (
    <div data-testid="swap-card" className="mx-auto w-full max-w-sm space-y-2 rounded-2xl border bg-card p-3.5 text-left text-sm text-card-foreground">
      <div className="flex items-start justify-between gap-2">
        <p className="flex items-center gap-1.5 font-semibold">
          <ArrowLeftRight aria-hidden className="size-4 shrink-0" /> Shift swap request
        </p>
        <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
      </div>
      <p>
        <span className="font-medium">{formatDate(card.shiftDate)}</span>, {card.shiftType}
      </p>
      <p className="text-muted-foreground">
        {card.fromName} asks {card.toName} to take this shift. Reason: {card.reason}
      </p>
      {card.conflicts.length > 0 && (
        <div className="space-y-1 rounded-lg bg-warning-tint p-2.5 text-warning-foreground">
          {card.conflicts.map((c, i) => (
            <p key={i} className="flex items-start gap-2">
              <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" /> {c.message}
            </p>
          ))}
        </div>
      )}
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {card.canRespond && (
          <>
            <Button size="sm" onClick={() => answer(true)}>
              Accept
            </Button>
            <Button size="sm" variant="outline" onClick={() => answer(false)}>
              Decline
            </Button>
          </>
        )}
        <Link href="/roster" className="rounded-md px-1.5 py-1 text-sm font-medium text-primary underline-offset-2 hover:underline">
          Open roster
        </Link>
        <time dateTime={sent} className="ml-auto text-[11px] text-muted-foreground">
          {formatTime(sent)}
        </time>
      </div>
    </div>
  );
}
