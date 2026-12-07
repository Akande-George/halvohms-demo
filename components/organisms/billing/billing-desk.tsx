"use client";

import Link from "next/link";
import { useState } from "react";
import { Banknote, CircleDollarSign, HandCoins, Receipt, ShieldCheck } from "lucide-react";
import { getBillingDesk, getFacility, PAYMENT_METHOD } from "@/lib/data";
import { useData, useSession } from "@/lib/hooks/use-data";
import { can } from "@/lib/permissions";
import { formatDate, formatTime } from "@/lib/utils/time";
import { formatNaira, formatNairaWhole } from "@/lib/utils/money";
import { CodeChip } from "@/components/atoms/code-chip";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { PageHeader } from "@/components/molecules/page-header";
import { SearchField } from "@/components/molecules/search-field";
import { StatTile } from "@/components/molecules/stat-tile";
import { BOARD_TAB, TabCount } from "@/components/molecules/tab-count";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PriceListPanel } from "./price-list-panel";
import { ReceiptDialog } from "./receipt-dialog";
import { TariffsPanel } from "./tariffs-panel";

/**
 * The cashier's desk: bills with something left to pay, today's payments
 * (the till), and the facility price list.
 */
export function BillingDesk() {
  const { session, user } = useSession();
  const scope = session?.activeFacility ?? "all";
  const seesTariffs = !!user && can(user.role, "price-list");
  const [search, setSearch] = useState("");
  const [receiptId, setReceiptId] = useState<string | null>(null);
  const { data, error } = useData(() => getBillingDesk(scope, search), [scope, search]);
  const where = scope !== "all" ? getFacility(scope).name : "all your facilities";

  return (
    <>
      <PageHeader title="Billing" description={`Bills, payments and prices at ${where}. HMO and NHIA shares are collected through claims, not at the till.`} />

      {error ? (
        <ErrorState error={error} />
      ) : !data ? (
        <BillingSkeleton />
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatTile
              icon={HandCoins}
              tone="ok"
              label="Collected today"
              value={formatNairaWhole(data.totals.collectedTodayKobo)}
              hint={`Cash ${formatNairaWhole(data.totals.byMethod.cash)} · POS ${formatNairaWhole(data.totals.byMethod.pos)} · Transfer ${formatNairaWhole(data.totals.byMethod["bank-transfer"])}`}
            />
            <StatTile icon={CircleDollarSign} tone="warn" label="Owed by patients" value={formatNairaWhole(data.totals.outstandingKobo)} index={1} />
            <StatTile icon={Receipt} tone="brand" label="Bills with a balance" value={String(data.totals.openBills)} index={2} />
            <StatTile icon={ShieldCheck} tone="info" label="HMO share on today's bills" value={formatNairaWhole(data.totals.insuranceTodayKobo)} index={3} />
          </div>

          <Tabs defaultValue="bills" className="gap-4">
            <div className="scroll-quiet -m-1 overflow-x-auto overflow-y-hidden p-1">
              <TabsList className="h-11 rounded-xl bg-card p-1 shadow-soft ring-1 ring-border">
                <TabsTrigger value="bills" className={BOARD_TAB}>
                  Bills to collect <TabCount n={data.bills.length} />
                </TabsTrigger>
                <TabsTrigger value="today" className={BOARD_TAB}>
                  Today&apos;s payments <TabCount n={data.takings.length} />
                </TabsTrigger>
                <TabsTrigger value="prices" className={BOARD_TAB}>
                  Price list
                </TabsTrigger>
                {seesTariffs && (
                  <TabsTrigger value="tariffs" className={BOARD_TAB}>
                    HMO tariffs
                  </TabsTrigger>
                )}
              </TabsList>
            </div>

            <TabsContent value="bills" className="space-y-3">
              <SearchField value={search} onChange={setSearch} label="Search bills" placeholder="Patient name, MRN or bill number" className="max-w-md" />
              <Card className="py-0 shadow-soft ring-border">
                {data.bills.length === 0 ? (
                  <EmptyState icon={Receipt} title={search ? "No bills match your search" : "No bills waiting for payment"} />
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/60 hover:bg-muted/60">
                        <TableHead className="pl-5">Patient</TableHead>
                        <TableHead>Bill</TableHead>
                        <TableHead className="hidden md:table-cell">Paid by</TableHead>
                        <TableHead className="text-right">Balance</TableHead>
                        <TableHead className="pr-5 text-right">
                          <span className="sr-only">Open</span>
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.bills.map((b) => (
                        <TableRow key={b.invoice.id}>
                          <TableCell className="pl-5">
                            <span className="font-medium">{b.patient.name}</span>
                            {b.patient.mrn && <span className="block font-mono text-xs text-muted-foreground">{b.patient.mrn}</span>}
                          </TableCell>
                          <TableCell>
                            <CodeChip>{b.invoice.invoiceNumber}</CodeChip>
                            <span className="mt-0.5 block text-xs text-muted-foreground">
                              {formatDate(b.invoice.createdAt)}
                              {b.ageDays > 0 && ` · ${b.ageDays} day${b.ageDays > 1 ? "s" : ""} old`}
                              {b.stillOpen && " · visit still open"}
                            </span>
                          </TableCell>
                          <TableCell className="hidden md:table-cell">
                            {b.payerName ? <StatusBadge tone="info">{b.payerName}</StatusBadge> : <StatusBadge tone="neutral">Self-pay</StatusBadge>}
                          </TableCell>
                          <TableCell className="text-right font-semibold tabular-nums">{formatNaira(b.balanceKobo)}</TableCell>
                          <TableCell className="pr-5 text-right">
                            <Button size="sm" asChild>
                              <Link href={`/billing/${b.invoice.id}`}>Open bill</Link>
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </Card>
            </TabsContent>

            <TabsContent value="today">
              <Card className="py-0 shadow-soft ring-border">
                {data.takings.length === 0 ? (
                  <EmptyState icon={Banknote} title="No payments taken yet today" />
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/60 hover:bg-muted/60">
                        <TableHead className="pl-5">Time</TableHead>
                        <TableHead>Receipt</TableHead>
                        <TableHead>Patient</TableHead>
                        <TableHead className="hidden md:table-cell">Method</TableHead>
                        <TableHead className="text-right">Amount</TableHead>
                        <TableHead className="hidden lg:table-cell">Cashier</TableHead>
                        <TableHead className="pr-5 text-right">
                          <span className="sr-only">Receipt</span>
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.takings.map((t) => (
                        <TableRow key={t.payment.id}>
                          <TableCell className="pl-5 font-mono tabular-nums">{formatTime(t.payment.receivedAt)}</TableCell>
                          <TableCell>
                            <CodeChip>{t.payment.receiptNumber}</CodeChip>
                          </TableCell>
                          <TableCell>{t.patientName}</TableCell>
                          <TableCell className="hidden md:table-cell">{PAYMENT_METHOD[t.payment.method]}</TableCell>
                          <TableCell className="text-right font-semibold tabular-nums">{formatNaira(t.payment.amountKobo)}</TableCell>
                          <TableCell className="hidden lg:table-cell">{t.cashier}</TableCell>
                          <TableCell className="pr-5 text-right">
                            <Button size="sm" variant="outline" onClick={() => setReceiptId(t.payment.id)}>
                              Receipt
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </Card>
            </TabsContent>

            <TabsContent value="prices">
              <PriceListPanel scope={scope} />
            </TabsContent>
            <TabsContent value="tariffs">{seesTariffs && <TariffsPanel scope={scope} />}</TabsContent>
          </Tabs>
        </div>
      )}
      <ReceiptDialog paymentId={receiptId} onClose={() => setReceiptId(null)} />
    </>
  );
}

export function BillingSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading billing">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[104px] rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-11 w-96 rounded-xl" />
      <Skeleton className="h-80 rounded-2xl" />
    </div>
  );
}
