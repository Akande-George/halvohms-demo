"use client";

import { useState, type FormEvent } from "react";
import { crossmatchBloodUnit, getBloodRecipients, type BloodUnitRow } from "@/lib/data";
import { BLOOD_GROUPS, isCompatible, withArticle } from "@/lib/codes/blood";
import type { BloodGroup } from "@/lib/types";
import { useData } from "@/lib/hooks/use-data";
import { SummaryList, useConfirm } from "@/components/molecules/confirm-provider";
import { ChoiceSelect } from "@/components/molecules/choice-select";
import { CodeSearch } from "@/components/molecules/code-search";
import { FormField } from "@/components/molecules/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/**
 * Crossmatch a unit for a patient who is admitted or in a visit. If the
 * patient's blood group is not on record yet, the lab enters the group it
 * found and it is saved to the record. Incompatible blood is blocked.
 */
export function CrossmatchDialog({ row, onClose }: { row: BloodUnitRow | null; onClose: () => void }) {
  return (
    <Dialog open={row !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl sm:max-w-md">{row && <CrossmatchForm key={row.unit.id} row={row} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function CrossmatchForm({ row, onClose }: { row: BloodUnitRow; onClose: () => void }) {
  const { data: recipients, error: loadError } = useData(() => getBloodRecipients(row.unit.facilityId), [row.unit.facilityId]);
  const [encounterId, setEncounterId] = useState("");
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("");
  const [errors, setErrors] = useState<{ patient?: string; group?: string; form?: string }>({});
  const confirm = useConfirm();
  const chosen = recipients?.find((r) => r.encounter.id === encounterId);
  const patientGroup = (chosen?.bloodGroup ?? group) as BloodGroup | "";
  const compatible = patientGroup ? isCompatible(patientGroup, row.unit.bloodGroup, row.unit.component) : undefined;
  // Match every word typed against the name, MRN and ward, e.g. "grace female"
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (recipients ?? []).filter((r) => {
    const text = `${r.patient.name} ${r.patient.mrn ?? ""} ${r.where}`.toLowerCase();
    return words.every((w) => text.includes(w));
  }).slice(0, 20);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!chosen) {
      setErrors({ patient: "Choose the patient" });
      document.getElementById("xm-patient")?.focus();
      return;
    }
    if (!patientGroup) {
      setErrors({ group: "Enter the blood group the lab found" });
      document.getElementById("xm-group")?.focus();
      return;
    }
    if (!compatible) {
      setErrors({ form: `${row.unit.bloodGroup} ${row.componentName.toLowerCase()} cannot be given to ${withArticle(patientGroup)} patient. Choose a compatible unit.` });
      return;
    }
    const ok = await confirm({
      title: "Reserve this unit for the patient?",
      description: "The unit is kept for this patient for 72 hours. After that it goes back on the shelf unless issued.",
      confirmLabel: "Reserve unit",
      details: (
        <SummaryList
          rows={[
            ["Unit", `${row.unit.unitNumber}, ${row.unit.bloodGroup} ${row.componentName.toLowerCase()}`],
            ["Patient", `${chosen.patient.name}${chosen.patient.mrn ? ` (${chosen.patient.mrn})` : ""}`],
            ["Patient's group", `${patientGroup}${chosen.bloodGroup ? "" : " (will be saved to the record)"}`],
          ]}
        />
      ),
    });
    if (!ok) return;
    try {
      crossmatchBloodUnit(row.unit.id, chosen.encounter.id, chosen.bloodGroup ? undefined : patientGroup);
      onClose();
    } catch (e) {
      setErrors({ form: (e as Error).message });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>Crossmatch: {row.unit.unitNumber}</DialogTitle>
        <DialogDescription>
          {row.unit.bloodGroup} {row.componentName.toLowerCase()}. Only patients admitted or in a visit at {row.facilityName} are listed.
        </DialogDescription>
      </DialogHeader>

      {chosen ? (
        <div className="space-y-1.5">
          <p className="text-sm font-medium">Patient</p>
          <div className="flex items-center gap-3 rounded-xl border bg-muted/40 px-3 py-2">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{chosen.patient.name}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {[chosen.patient.mrn, chosen.where, chosen.bloodGroup ?? "group not known"].filter(Boolean).join(" · ")}
              </span>
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setEncounterId("");
                setGroup("");
                setErrors({});
                // Put the cursor back in the search box
                setTimeout(() => document.getElementById("xm-patient")?.focus(), 0);
              }}
            >
              Change
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-1">
          <CodeSearch
            id="xm-patient"
            label="Patient"
            placeholder={recipients?.length === 0 ? "No patients in a visit or on a ward" : "Search by name, MRN or ward"}
            minChars={1}
            query={query}
            onQuery={setQuery}
            onPick={(id) => {
              setEncounterId(id);
              setGroup("");
              setErrors({});
            }}
            options={matches.map((r) => ({ key: r.encounter.id, title: r.patient.name, subtitle: [r.patient.mrn, r.where].filter(Boolean).join(" · "), meta: r.bloodGroup ?? "Group not known" }))}
          />
          {(errors.patient ?? loadError?.message) && (
            <p role="alert" className="text-xs font-medium text-destructive-foreground">
              {errors.patient ?? loadError?.message}
            </p>
          )}
        </div>
      )}

      {chosen && !chosen.bloodGroup && (
        <FormField id="xm-group" label="Patient's blood group" hint="Not on the record yet. Enter the group from today's grouping." error={errors.group}>
          <ChoiceSelect id="xm-group" value={group} invalid={!!errors.group} onChange={(v) => setGroup(v)} options={BLOOD_GROUPS.map((g) => ({ value: g, label: g }))} />
        </FormField>
      )}

      {compatible !== undefined && (
        <p role="status" className={compatible ? "rounded-lg bg-success-tint px-3 py-2 text-sm text-success-foreground" : "rounded-lg bg-destructive-tint px-3 py-2 text-sm font-medium text-destructive-foreground"}>
          {compatible ? `Compatible: ${row.unit.bloodGroup} ${row.componentName.toLowerCase()} can be given to ${withArticle(patientGroup)} patient.` : `Not compatible: ${withArticle(patientGroup)} patient cannot get ${row.unit.bloodGroup} ${row.componentName.toLowerCase()}.`}
        </p>
      )}

      {errors.form && (
        <p role="alert" className="text-sm font-medium text-destructive-foreground">
          {errors.form}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={compatible === false}>
          Reserve unit
        </Button>
      </DialogFooter>
    </form>
  );
}
