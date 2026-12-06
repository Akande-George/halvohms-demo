"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { searchIcd10, setClaimDiagnosis } from "@/lib/data";
import type { Claim, Coding } from "@/lib/types";
import { CodeChip } from "@/components/atoms/code-chip";
import { CodeSearch } from "@/components/molecules/code-search";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** Add or remove ICD-10 diagnoses on a draft or queried claim. */
export function ClaimDiagnosisDialog({ claim, open, onClose }: { claim: Claim; open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl sm:max-w-lg">{open && <DiagnosisForm claim={claim} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function DiagnosisForm({ claim, onClose }: { claim: Claim; onClose: () => void }) {
  const [codes, setCodes] = useState<Pick<Coding, "code" | "display">[]>(claim.diagnosis);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string>();
  const matches = searchIcd10(query, 8).filter((d) => !codes.some((c) => c.code === d.code));

  function save() {
    try {
      setClaimDiagnosis(claim.id, codes.map((c) => c.code));
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div className="space-y-4">
      <DialogHeader>
        <DialogTitle>Diagnoses on {claim.claimNumber}</DialogTitle>
        <DialogDescription>Use the ICD-10 codes that explain every service on the claim. Missing or vague codes are a common reason for queries.</DialogDescription>
      </DialogHeader>
      <CodeSearch
        id="claim-dx"
        label="Add an ICD-10 diagnosis"
        placeholder="Condition name or code"
        query={query}
        onQuery={setQuery}
        options={matches.map((d) => ({ key: d.code, title: d.display, code: d.code }))}
        onPick={(code) => {
          const d = matches.find((x) => x.code === code);
          if (d) setCodes((list) => [...list, { code: d.code, display: d.display }]);
          setError(undefined);
        }}
      />
      {codes.length === 0 ? (
        <p className="rounded-lg border border-dashed px-3 py-3 text-sm text-muted-foreground">No diagnoses yet. Search above to add one.</p>
      ) : (
        <ul className="divide-y rounded-lg border text-sm" aria-label="Diagnoses on this claim">
          {codes.map((c) => (
            <li key={c.code} className="flex items-center gap-2 px-3 py-1.5">
              <CodeChip>{c.code}</CodeChip>
              <span className="flex-1">{c.display}</span>
              <Button type="button" variant="ghost" size="icon" className="size-7" aria-label={`Remove ${c.display}`} onClick={() => setCodes((list) => list.filter((x) => x.code !== c.code))}>
                <X aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive-foreground">
          {error}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="button" onClick={save}>
          Save diagnoses
        </Button>
      </DialogFooter>
    </div>
  );
}
