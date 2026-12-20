"use client";

import { useState, type ReactNode } from "react";
import { Droplet, PackageCheck, ShieldQuestion, Syringe, TriangleAlert } from "lucide-react";
import { getBloodBank, getFacility, releaseBloodReservation, type BloodUnitRow } from "@/lib/data";
import { bloodComponent } from "@/lib/codes/blood";
import { useData, useSession } from "@/lib/hooks/use-data";
import { can } from "@/lib/permissions";
import { StatusBadge } from "@/components/atoms/status-badge";
import { useConfirm } from "@/components/molecules/confirm-provider";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { PageHeader } from "@/components/molecules/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DiscardDialog, IssueDialog, ScreeningDialog } from "./blood-action-dialogs";
import { BloodStockGrid } from "./blood-stock-grid";
import { BloodUnitListRow } from "./blood-unit-row";
import { CrossmatchDialog } from "./crossmatch-dialog";
import { ReceiveBloodDialog } from "./receive-blood-dialog";

type ActionKind = "screen" | "crossmatch" | "issue" | "discard";
type Open = { kind: ActionKind; row: BloodUnitRow } | null;

/**
 * The blood bank: stock by blood group, then each bag through its steps:
 * awaiting screening → on the shelf → crossmatched → issued (or discarded).
 * Doctors and nurses can look; lab scientists do the work.
 */
export function BloodBankBoard() {
  const { user, session } = useSession();
  const scope = session?.activeFacility ?? "all";
  const { data: bank, error } = useData(() => getBloodBank(scope), [scope]);
  const [open, setOpen] = useState<Open>(null);
  const [receiving, setReceiving] = useState(false);
  const [actionError, setActionError] = useState<Error | null>(null);
  const confirm = useConfirm();
  if (!user) return null;

  const canReceive = scope !== "all" && can(user, "blood-bank", "create");
  const canWork = can(user, "blood-bank", "update");
  const canIssue = can(user, "blood-bank", "approve");
  const where = scope !== "all" ? getFacility(scope).name : "all your facilities";
  const show = (kind: ActionKind, row: BloodUnitRow) => () => setOpen({ kind, row });
  const rowFor = (kind: ActionKind) => (open?.kind === kind ? open.row : null);

  async function release(row: BloodUnitRow) {
    const ok = await confirm({ title: "Put this unit back on the shelf?", description: `The crossmatch for ${row.patient?.name ?? "the patient"} is cancelled. Crossmatch again if blood is still needed.`, confirmLabel: "Release unit" });
    if (!ok) return;
    try {
      releaseBloodReservation(row.unit.id);
      setActionError(null);
    } catch (e) {
      setActionError(e as Error);
    }
  }

  // An expired unit's main button is Discard, so it stands out
  const discard = (row: BloodUnitRow) =>
    canWork && (
      <Button size="sm" variant={row.expired ? "default" : "ghost"} onClick={show("discard", row)}>
        Discard
      </Button>
    );

  const tabs: { key: string; label: string; rows: BloodUnitRow[] | undefined; empty: string; icon: typeof Droplet; actions: (row: BloodUnitRow) => ReactNode }[] = [
    {
      key: "available",
      label: "On the shelf",
      rows: bank?.available,
      empty: "No screened units on the shelf",
      icon: Droplet,
      actions: (row) =>
        canWork && (
          <>
            {!row.expired && (
              <Button size="sm" onClick={show("crossmatch", row)}>
                Crossmatch
              </Button>
            )}
            {discard(row)}
          </>
        ),
    },
    {
      key: "quarantine",
      label: "Awaiting screening",
      rows: bank?.quarantine,
      empty: "No units waiting for screening",
      icon: ShieldQuestion,
      actions: (row) =>
        canWork && (
          <>
            <Button size="sm" onClick={show("screen", row)}>
              Record screening
            </Button>
            {discard(row)}
          </>
        ),
    },
    {
      key: "reserved",
      label: "Crossmatched",
      rows: bank?.reserved,
      empty: "No units crossmatched for patients",
      icon: Syringe,
      actions: (row) => (
        <>
          {canIssue && !row.expired && !row.reservationLapsed && (
            <Button size="sm" onClick={show("issue", row)}>
              Issue
            </Button>
          )}
          {canWork && (
            <Button size="sm" variant="outline" onClick={() => release(row)}>
              Release
            </Button>
          )}
          {discard(row)}
        </>
      ),
    },
    { key: "history", label: "Issued and discarded", rows: bank?.history, empty: "Nothing issued or discarded in the last 30 days", icon: PackageCheck, actions: () => null },
  ];

  return (
    <>
      <PageHeader
        title="Blood bank"
        description={`Blood and blood components at ${where}. Units that expire soonest are listed first.`}
        actions={
          <>
            {bank && bank.lowStock.length > 0 && <StatusBadge tone="danger">{bank.lowStock.length} low stock</StatusBadge>}
            {bank && bank.expiringSoon > 0 && <StatusBadge tone="warn">{bank.expiringSoon} expiring soon</StatusBadge>}
            {canReceive && <Button onClick={() => setReceiving(true)}>Receive blood</Button>}
          </>
        }
      />

      {bank && (bank.lowStock.length > 0 || bank.expired > 0) && (
        <Alert className="mb-4 border-destructive/25 bg-destructive-tint text-destructive-foreground">
          <TriangleAlert aria-hidden />
          <AlertDescription className="text-destructive-foreground">
            {bank.lowStock.length > 0 && (
              <span className="block">
                Low stock: {bank.lowStock.map((s) => `${s.group} ${bloodComponent(s.component).name.toLowerCase()} (${s.available} of ${s.minimum})`).join(", ")}. Call donors or order from the National Blood Service.
              </span>
            )}
            {bank.expired > 0 && (
              <span className="block">
                {bank.expired === 1 ? "1 expired unit is" : `${bank.expired} expired units are`} still on the shelf. Discard {bank.expired === 1 ? "it" : "them"} so no one uses {bank.expired === 1 ? "it" : "them"}.
              </span>
            )}
          </AlertDescription>
        </Alert>
      )}
      {actionError && (
        <div className="mb-4">
          <ErrorState error={actionError} />
        </div>
      )}

      {error ? (
        <ErrorState error={error} />
      ) : !bank ? (
        <div className="space-y-3" aria-busy="true" aria-label="Loading blood bank">
          <Skeleton className="h-64 rounded-2xl" />
          <Skeleton className="h-11 w-full max-w-xl rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
        </div>
      ) : (
        <div className="space-y-5">
          <BloodStockGrid stock={bank.stock} />
          <Tabs defaultValue="available" className="gap-4">
            <div className="scroll-quiet -m-1 overflow-x-auto overflow-y-hidden p-1">
              <TabsList className="h-11 rounded-xl bg-card p-1 shadow-soft ring-1 ring-border">
                {tabs.map((t) => (
                  <TabsTrigger key={t.key} value={t.key} className="h-9 gap-2 rounded-lg px-3.5 data-[state=active]:bg-accent data-[state=active]:text-accent-foreground data-[state=active]:shadow-none">
                    {t.label}
                    <span className="grid h-5 min-w-5 place-items-center rounded-full bg-muted px-1.5 text-xs font-semibold tabular-nums">{t.rows?.length ?? 0}</span>
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>
            {tabs.map((t) => (
              <TabsContent key={t.key} value={t.key}>
                <Card className="py-0 shadow-soft ring-border">
                  {!t.rows?.length ? (
                    <EmptyState icon={t.icon} title={t.empty} />
                  ) : (
                    <ul className="divide-y" aria-label={t.label}>
                      {t.rows.map((row) => (
                        <BloodUnitListRow key={row.unit.id} row={row} actions={t.actions(row)} />
                      ))}
                    </ul>
                  )}
                </Card>
              </TabsContent>
            ))}
          </Tabs>
        </div>
      )}

      <ReceiveBloodDialog open={receiving} onClose={() => setReceiving(false)} />
      <ScreeningDialog row={rowFor("screen")} onClose={() => setOpen(null)} />
      <CrossmatchDialog row={rowFor("crossmatch")} onClose={() => setOpen(null)} />
      <IssueDialog row={rowFor("issue")} onClose={() => setOpen(null)} />
      <DiscardDialog row={rowFor("discard")} onClose={() => setOpen(null)} />
    </>
  );
}
