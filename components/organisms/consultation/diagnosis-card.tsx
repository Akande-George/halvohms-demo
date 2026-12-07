"use client";

import { useState } from "react";
import { Stethoscope } from "lucide-react";
import { addDiagnosis, searchIcd10, updateCondition, type Consultation } from "@/lib/data";
import { useSession } from "@/lib/hooks/use-data";
import { can } from "@/lib/permissions";
import type { Condition } from "@/lib/types";
import { CodeChip } from "@/components/atoms/code-chip";
import { StatusBadge } from "@/components/atoms/status-badge";
import { CodeSearch } from "@/components/molecules/code-search";
import { PERMANENT_NOTE, SummaryList, useConfirm } from "@/components/molecules/confirm-provider";
import { EmptyState } from "@/components/molecules/empty-state";
import { PanelCard } from "@/components/molecules/panel-card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

/** ICD-10 coded diagnoses for this visit. Provisional ones can be confirmed later (e.g. after a lab result). */
export function DiagnosisCard({ consultation }: { consultation: Consultation }) {
  const { user } = useSession();
  const [query, setQuery] = useState("");
  const [verification, setVerification] = useState<Condition["verificationStatus"]>("confirmed");
  const [error, setError] = useState<string>();
  const canAdd = consultation.canWrite && !!user && can(user.role, "diagnoses", "create");
  const already = new Set(consultation.diagnoses.map((d) => d.code.code));
  const confirm = useConfirm();

  // A diagnosis goes on the record and on claims, so ask first
  async function add(code: string) {
    const display = searchIcd10(code, 1).find((c) => c.code === code)?.display ?? code;
    const ok = await confirm({
      title: "Add this diagnosis?",
      description: PERMANENT_NOTE,
      confirmLabel: "Add diagnosis",
      kind: "permanent",
      details: <SummaryList rows={[["ICD-10", `${code} ${display}`], ["Certainty", verification === "confirmed" ? "Confirmed" : "Provisional"]]} />,
    });
    if (ok) run(() => addDiagnosis(consultation.encounter.id, code, { verification }));
  }

  const run = (action: () => unknown) => {
    try {
      action();
      setError(undefined);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <PanelCard title="Diagnoses" description="ICD-10 codes, used for claims and reports">
      {consultation.diagnoses.length === 0 ? (
        <EmptyState icon={Stethoscope} title="No diagnosis yet" />
      ) : (
        <ul className="divide-y border-t">
          {consultation.diagnoses.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
              <CodeChip>{d.code.code}</CodeChip>
              <span className="min-w-0 flex-1 text-sm font-medium">{d.code.display}</span>
              <StatusBadge tone={d.verificationStatus === "confirmed" ? "ok" : "warn"}>{d.verificationStatus === "confirmed" ? "Confirmed" : "Provisional"}</StatusBadge>
              {canAdd && d.verificationStatus === "provisional" && (
                <Button size="sm" variant="ghost" onClick={() => run(() => updateCondition(d.id, { verificationStatus: "confirmed" }))}>
                  Confirm
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {canAdd && (
        <div className="space-y-3 border-t px-5 py-4">
          <RadioGroup value={verification} onValueChange={(v) => setVerification(v as Condition["verificationStatus"])} className="flex gap-5" aria-label="Diagnosis certainty">
            <div className="flex items-center gap-2">
              <RadioGroupItem id="dx-confirmed" value="confirmed" />
              <Label htmlFor="dx-confirmed" className="font-normal">
                Confirmed
              </Label>
            </div>
            <div className="flex items-center gap-2">
              <RadioGroupItem id="dx-provisional" value="provisional" />
              <Label htmlFor="dx-provisional" className="font-normal">
                Provisional (waiting for tests)
              </Label>
            </div>
          </RadioGroup>
          <CodeSearch
            id="icd10-search"
            label="Add a diagnosis"
            placeholder="Search ICD-10, e.g. malaria or B50"
            query={query}
            onQuery={setQuery}
            options={searchIcd10(query, 8)
              .filter((c) => !already.has(c.code))
              .map((c) => ({ key: c.code, code: c.code, title: c.display }))}
            onPick={(code) => void add(code)}
          />
          {error && <p className="text-sm text-destructive-foreground">{error}</p>}
        </div>
      )}
    </PanelCard>
  );
}
