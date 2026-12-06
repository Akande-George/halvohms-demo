"use client";

import { useState } from "react";
import { CircleCheck, CircleX, SearchCheck } from "lucide-react";
import { checkEligibility, type EligibilityResult } from "@/lib/data";
import type { ChargeCategory } from "@/lib/types";
import { formatNaira } from "@/lib/utils/money";
import { formatDate } from "@/lib/utils/time";
import { cn } from "@/lib/utils/cn";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { EmptyState } from "@/components/molecules/empty-state";
import { FormField } from "@/components/molecules/form-field";
import { InfoList } from "@/components/molecules/info-list";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CATEGORY_LABEL } from "../billing/price-list-panel";
import { PatientPicker, type PickedPatient } from "../patients/patient-picker";

const SERVICES = [{ value: "all", label: "Any service" }, ...Object.entries(CATEGORY_LABEL).map(([value, label]) => ({ value, label }))];

/**
 * Before seeing an insured patient: is their HMO or NHIA cover active, how
 * much is left this year, and does this service need a pre-authorisation?
 * The check runs on the button (not on every render) because each check is
 * written to the patient's audit log.
 */
export function EligibilityPanel() {
  const [patient, setPatient] = useState<PickedPatient | null>(null);
  const [service, setService] = useState("all");
  const [result, setResult] = useState<{ name: string; data: EligibilityResult }>();
  const [error, setError] = useState<string>();

  function check() {
    if (!patient) return setError("Find the patient first");
    try {
      setResult({ name: patient.name, data: checkEligibility(patient.id, service === "all" ? undefined : (service as ChargeCategory)) });
      setError(undefined);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-5">
      <Card className="shadow-soft gap-4 p-5 ring-border lg:col-span-2">
        <h2 className="text-base font-semibold tracking-tight">Check cover</h2>
        <FormField id="patient-search" label="Patient" error={error}>
          <PatientPicker
            value={patient}
            onChange={(p) => {
              setPatient(p);
              setResult(undefined);
              setError(undefined);
            }}
            invalid={!!error}
          />
        </FormField>
        <FormField id="elig-service" label="Service">
          <ChoiceSelect id="elig-service" value={service} onChange={setService} options={SERVICES} />
        </FormField>
        <Button onClick={check} className="self-start">
          <SearchCheck aria-hidden /> Check eligibility
        </Button>
      </Card>

      <div className="lg:col-span-3" aria-live="polite">
        {result ? (
          <EligibilityCard name={result.name} result={result.data} />
        ) : (
          <Card className="py-0 shadow-soft ring-border">
            <EmptyState icon={SearchCheck} title="Find a patient to check their cover">
              Each check is recorded in the patient&apos;s audit log.
            </EmptyState>
          </Card>
        )}
      </div>
    </div>
  );
}

function EligibilityCard({ name, result }: { name: string; result: EligibilityResult }) {
  const { eligible, coverage, payer, plan } = result;
  return (
    <Card className={cn("shadow-soft gap-4 p-5 ring-border", eligible ? "ring-success/40" : "ring-destructive/40")}>
      <div className="flex items-start gap-3">
        {eligible ? <CircleCheck aria-hidden className="size-7 shrink-0 text-success" /> : <CircleX aria-hidden className="size-7 shrink-0 text-destructive" />}
        <div>
          <p className="text-lg font-semibold tracking-tight">{eligible ? `${name} is covered` : `${name} is not covered`}</p>
          <ul className="mt-1 space-y-0.5 text-sm text-muted-foreground">
            {result.messages.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </div>
      </div>
      {coverage && payer && plan && (
        <>
          <InfoList
            className="border-t pt-4"
            items={[
              { label: "Payer", value: payer.name },
              { label: "Plan", value: `${plan.name} (${plan.tier})` },
              { label: "Enrollee ID", value: <span className="font-mono">{coverage.enrolleeId}</span> },
              { label: "Cover period", value: `${formatDate(coverage.periodStart)} to ${formatDate(coverage.periodEnd)}` },
              { label: "Used this year", value: formatNaira(coverage.usedKobo) },
              { label: "Left this year", value: <span className="font-semibold">{formatNaira(result.remainingKobo)}</span> },
            ]}
          />
          <div className="border-t pt-4">
            <h3 className="text-sm font-semibold">What the plan covers</h3>
            <ul className="mt-2 grid gap-1.5 text-sm sm:grid-cols-2">
              {plan.benefits.map((b) => (
                <li key={b.category} className="flex justify-between gap-2 rounded-md bg-muted/60 px-3 py-1.5">
                  <span>{CATEGORY_LABEL[b.category]}</span>
                  <span className="text-muted-foreground">
                    {b.copayPercent ? `${b.copayPercent}% co-pay` : "No co-pay"}
                    {b.requiresPreAuth && " · pre-auth"}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </Card>
  );
}
