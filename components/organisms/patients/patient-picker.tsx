"use client";

import { useDeferredValue, useState } from "react";
import { formatAge, getPatientList, type PatientListRow } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import { CodeChip } from "@/components/atoms/code-chip";
import { PatientIdentity } from "@/components/molecules/patient-identity";
import { SearchField } from "@/components/molecules/search-field";
import { Button } from "@/components/ui/button";

export interface PickedPatient {
  id: string;
  name: string;
}

/**
 * Find a patient registered at this facility and pick them.
 * Used by the booking and walk-in forms. New patients are registered on the
 * Patients page first (so the duplicate check always runs).
 */
export function PatientPicker({ value, onChange, invalid }: { value: PickedPatient | null; onChange: (patient: PickedPatient | null) => void; invalid?: boolean }) {
  const [search, setSearch] = useState("");
  const query = useDeferredValue(search.trim());
  const { data: rows = [] } = useData(() => (query.length >= 2 ? getPatientList({ search: query }).slice(0, 5) : []), [query]);

  if (value) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-lg border bg-card px-3 py-2">
        <span className="truncate text-sm font-medium">{value.name}</span>
        <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)}>
          Change
        </Button>
      </div>
    );
  }

  const pick = (row: PatientListRow) => {
    onChange({ id: row.patient.id, name: row.name });
    setSearch("");
  };

  return (
    <div className="space-y-2">
      <SearchField id="patient-search" value={search} onChange={setSearch} label="Find patient" placeholder="Name, MRN or phone" invalid={invalid} />
      {query.length >= 2 && (
        <ul className="divide-y overflow-hidden rounded-lg border bg-card" aria-label="Matching patients">
          {rows.length === 0 && <li className="px-3 py-3 text-sm text-muted-foreground">No patient here matches. Register them on the Patients page first.</li>}
          {rows.map((row) => (
            <li key={row.patient.id}>
              <button type="button" onClick={() => pick(row)} className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-accent focus-visible:bg-accent focus-visible:outline-none">
                <PatientIdentity given={row.patient.name.given} family={row.patient.name.family} name={row.name} age={row.age} ageLabel={formatAge(row.patient.birthDate)} gender={row.patient.gender} />
                {row.mrn && <CodeChip>{row.mrn}</CodeChip>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
