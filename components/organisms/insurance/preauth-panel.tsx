"use client";

import { useState } from "react";
import { FileClock, Plus } from "lucide-react";
import type { PreAuthRow } from "@/lib/data";
import { formatNaira } from "@/lib/utils/money";
import { formatDateTime } from "@/lib/utils/time";
import { cn } from "@/lib/utils/cn";
import { CodeChip } from "@/components/atoms/code-chip";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { RichText } from "@/components/ui/rich-text";
import { PREAUTH_STATUS } from "../patients/chart/status-labels";
import { PreAuthDecideDialog } from "./preauth-decide-dialog";
import { PreAuthReplyDialog } from "./preauth-reply-dialog";
import { PreAuthRequestDialog } from "./preauth-request-dialog";

/**
 * Pre-authorisations: the hospital asks before giving costly care; the HMO
 * approves (with a PA code), asks a question, or denies. The back-and-forth
 * is kept as a short conversation on each request.
 */
export function PreAuthPanel({ rows, isPayer, canRequest, canDecide, scope }: { rows: PreAuthRow[]; isPayer: boolean; canRequest: boolean; canDecide: boolean; scope: string }) {
  const [requesting, setRequesting] = useState(false);
  const [deciding, setDeciding] = useState<PreAuthRow | null>(null);
  const [replying, setReplying] = useState<PreAuthRow | null>(null);

  // Whose turn it is: HMO reps act on new requests, the hospital on questions
  const needsMe = (r: PreAuthRow) => (isPayer ? canDecide && r.preAuth.preAuthStatus === "requested" : canRequest && r.preAuth.preAuthStatus === "queried");
  const sorted = [...rows].sort((a, b) => Number(needsMe(b)) - Number(needsMe(a)));

  return (
    <div className="space-y-3">
      {canRequest && (
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => setRequesting(true)} disabled={scope === "all"}>
            <Plus aria-hidden /> Request pre-authorisation
          </Button>
          {scope === "all" && <span className="text-sm text-muted-foreground">Choose a facility in the top bar to make a request.</span>}
        </div>
      )}

      {sorted.length === 0 ? (
        <Card className="py-0 shadow-soft ring-border">
          <EmptyState icon={FileClock} title="No pre-authorisation requests" />
        </Card>
      ) : (
        <ul className="grid gap-3 xl:grid-cols-2">
          {sorted.map((r) => {
            const status = PREAUTH_STATUS[r.preAuth.preAuthStatus];
            const thread = (r.preAuth.responseNote ?? "").split("\n").filter(Boolean);
            const mine = needsMe(r);
            return (
              <li key={r.preAuth.id}>
                <Card className={cn("shadow-soft h-full gap-3 p-4 ring-border", mine && "ring-primary/50")}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold">{r.patient.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {isPayer ? r.facilityName : r.payerName} · asked by {r.requestedBy} · {formatDateTime(r.preAuth.requestedAt)}
                      </p>
                    </div>
                    <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
                  </div>

                  <ul className="space-y-1 text-sm">
                    {r.preAuth.services.map((s) => (
                      <li key={s.code.code} className="flex justify-between gap-3">
                        <span>{s.code.display}</span>
                        <span className="tabular-nums">{formatNaira(s.amountKobo)}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    For
                    {r.preAuth.diagnosis.map((d) => (
                      <span key={d.code} className="inline-flex items-center gap-1">
                        <CodeChip>{d.code}</CodeChip> {d.display}
                      </span>
                    ))}
                  </p>

                  {thread.length > 0 && (
                    <ul className="space-y-1.5 border-t pt-3 text-sm" aria-label="Conversation with the HMO">
                      {thread.map((line, i) => {
                        const hospital = line.startsWith("Hospital");
                        const text = line.replace(/^(Hospital note|Hospital|HMO):\s*/, "");
                        return (
                          <li key={i} className={cn("rounded-lg px-3 py-1.5", hospital ? "bg-muted/70" : "bg-info-tint text-info-foreground")}>
                            <span className="block text-xs font-medium">{hospital ? "Hospital" : r.payerName}</span>
                            <RichText value={text} />
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  <div className="mt-auto flex flex-wrap items-center gap-2 border-t pt-3">
                    {r.preAuth.authCode && (
                      <span className="text-sm">
                        Code <CodeChip>{r.preAuth.authCode}</CodeChip>
                      </span>
                    )}
                    <span className="text-sm font-semibold tabular-nums">Total {formatNaira(r.preAuth.totalKobo)}</span>
                    {mine && isPayer && (
                      <Button size="sm" className="ml-auto" onClick={() => setDeciding(r)}>
                        Decide
                      </Button>
                    )}
                    {mine && !isPayer && (
                      <Button size="sm" className="ml-auto" onClick={() => setReplying(r)}>
                        Answer the HMO
                      </Button>
                    )}
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      <PreAuthRequestDialog open={requesting} facilityId={scope} onClose={() => setRequesting(false)} />
      <PreAuthDecideDialog row={deciding} onClose={() => setDeciding(null)} />
      <PreAuthReplyDialog row={replying} onClose={() => setReplying(null)} />
    </div>
  );
}
