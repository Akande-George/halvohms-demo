"use client";

import { useConfirm } from "@/components/molecules/confirm-provider";
import { History, Siren } from "lucide-react";
import { CONSENT_PURPOSE_LABELS, getRecordAccessHistory, recordConsent, withdrawConsent, type PatientChart } from "@/lib/data";
import { useData, useSession } from "@/lib/hooks/use-data";
import { can } from "@/lib/permissions";
import type { ConsentPurpose } from "@/lib/types";
import { formatDate, formatDateTime } from "@/lib/utils/time";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { PanelCard } from "@/components/molecules/panel-card";
import { Button } from "@/components/ui/button";
import { AccessReportDialog } from "./access-report-dialog";

const ACTION_WORDS: Record<string, string> = {
  read: "Opened",
  list: "Searched",
  create: "Added",
  update: "Changed",
  "status-change": "Changed status",
  "break-glass": "Emergency access",
  export: "Exported",
  print: "Printed",
};

const METHOD: Record<string, string> = { written: "signed form", verbal: "verbal, witnessed", digital: "signed on a tablet" };

/** Consent by purpose (NDPA 2023), and who has looked at the record. */
export function PrivacyTab({ chart }: { chart: PatientChart }) {
  const { user } = useSession();
  const confirm = useConfirm();
  const patientId = chart.patient.id;
  const { data: history = [], error } = useData(() => getRecordAccessHistory(patientId), [patientId]);
  if (!user) return null;

  const canAdd = can(user.role, "consent", "create");
  const canWithdraw = can(user.role, "consent", "update");
  const activePurposes = new Set(chart.consents.filter((c) => c.consentStatus === "active").map((c) => c.purpose));
  const missing = (Object.keys(CONSENT_PURPOSE_LABELS) as ConsentPurpose[]).filter((p) => !activePurposes.has(p));
  const facility = chart.patient.mrns.find((m) => user.facilityIds.includes(m.facilityId))?.facilityId;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <PanelCard title="Consent" description="What the patient has agreed to, by purpose">
        <ul className="divide-y border-t">
          {chart.consents.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm text-foreground">{CONSENT_PURPOSE_LABELS[c.purpose]}</p>
                <p className="text-xs text-muted-foreground">
                  {c.consentStatus === "withdrawn" ? `Withdrawn ${formatDate(c.withdrawnAt)}` : `Given ${formatDate(c.givenAt)}, ${METHOD[c.method]}`}
                </p>
              </div>
              <StatusBadge tone={c.consentStatus === "active" ? "ok" : "neutral"}>{c.consentStatus === "active" ? "Given" : "Withdrawn"}</StatusBadge>
              {canWithdraw && c.consentStatus === "active" && c.purpose !== "treatment" && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={async () => {
                    const ok = await confirm({ title: "Withdraw this consent?", description: "Sharing for this purpose stops from now on. The withdrawal is kept in the consent record.", confirmLabel: "Withdraw consent", kind: "permanent", details: CONSENT_PURPOSE_LABELS[c.purpose] });
                    if (ok) withdrawConsent(c.id);
                  }}
                >
                  Withdraw
                </Button>
              )}
            </li>
          ))}
        </ul>
        {canAdd && facility && missing.length > 0 && (
          <div className="border-t px-5 py-4">
            <p className="text-xs font-medium text-muted-foreground">Record new consent (signed form)</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {missing.map((purpose) => (
                <Button
                  key={purpose}
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    const ok = await confirm({ title: "Record this consent?", description: "Only record it once the patient has signed the form. It is kept in the consent record.", confirmLabel: "Record consent", kind: "permanent", details: CONSENT_PURPOSE_LABELS[purpose] });
                    if (ok) recordConsent(patientId, purpose, "written", facility);
                  }}
                >
                  + {CONSENT_PURPOSE_LABELS[purpose]}
                </Button>
              ))}
            </div>
          </div>
        )}
      </PanelCard>

      <PanelCard title="Who has opened this record" description="Every read and change is logged">
        <div className="-mt-1 px-5 pb-3">
          <AccessReportDialog patientId={patientId} />
        </div>
        {error ? (
          <div className="px-5 pb-5">
            <ErrorState error={error} />
          </div>
        ) : history.length === 0 ? (
          <EmptyState icon={History} title="No access recorded yet" />
        ) : (
          <ul className="max-h-[28rem] divide-y overflow-y-auto border-t">
            {history.map(({ event, who, facilityName }) => (
              <li key={event.id} className={event.breakGlass ? "bg-destructive-tint px-5 py-3" : "px-5 py-3"}>
                <p className="flex flex-wrap items-center gap-2 text-sm text-foreground">
                  {event.breakGlass && <Siren aria-label="Emergency access" className="size-3.5 text-destructive-foreground" />}
                  <span className="font-medium">{who}</span>
                  <span className="text-muted-foreground">{ACTION_WORDS[event.action] ?? event.action}</span>
                </p>
                <p className="text-xs text-muted-foreground">
                  {formatDateTime(event.at)} · {facilityName}
                  {event.summary ? ` · ${event.summary}` : ""}
                </p>
                {event.reason && <p className="mt-0.5 text-xs text-foreground">Reason: {event.reason}</p>}
              </li>
            ))}
          </ul>
        )}
      </PanelCard>
    </div>
  );
}
