"use client";

import Link from "next/link";
import { useDeferredValue, useState } from "react";
import { useRouter } from "next/navigation";
import { TriangleAlert, UserPlus, Users } from "lucide-react";
import { formatAge, getFacility, getPatientList } from "@/lib/data";
import { useData, useSession } from "@/lib/hooks/use-data";
import { can } from "@/lib/permissions";
import { formatDate } from "@/lib/utils/time";
import { CodeChip } from "@/components/atoms/code-chip";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { PageHeader } from "@/components/molecules/page-header";
import { PatientIdentity } from "@/components/molecules/patient-identity";
import { SearchField } from "@/components/molecules/search-field";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { GroupIndexPanel } from "./group-index-panel";

/** How many rows to draw at once; searching narrows the list. */
const SHOW = 50;

/** The Patients page: search, the patient table, and the group-wide lookup. */
export function PatientList() {
  const router = useRouter();
  const { user, session } = useSession();
  const [search, setSearch] = useState("");
  // Typing stays smooth: the list catches up a moment later
  const query = useDeferredValue(search.trim());
  const scope = session?.activeFacility ?? "all";
  const { data: rows, error } = useData(() => getPatientList({ search: query.length >= 2 ? query : undefined, scope }), [query, scope]);
  if (!user) return null;

  const where = scope === "all" ? "all your facilities" : getFacility(scope).name;
  const canRegister = can(user.role, "patients", "create");
  const isHmo = user.role === "hmo-rep";

  return (
    <>
      <PageHeader
        title="Patients"
        description={isHmo ? "Your HMO's enrollees who have been seen at this group." : `Everyone registered at ${where}. Search by name, MPI id, MRN, phone or NIN.`}
        actions={
          canRegister && (
            <Button asChild>
              <Link href="/patients/new">
                <UserPlus aria-hidden /> Register patient
              </Link>
            </Button>
          )
        }
      />
      <SearchField value={search} onChange={setSearch} label="Search patients" placeholder="Name, MPI id, MRN, phone or NIN" className="mb-4 max-w-xl" />

      {error ? (
        <ErrorState error={error} />
      ) : !rows || rows.length === 0 ? (
        <Card className="shadow-soft ring-border">
          <EmptyState icon={Users} title={query ? `No patients match "${query}" here` : "No patients yet"}>
            {query ? "Check the spelling, or look below for matches at other facilities." : "Registered patients will appear here."}
          </EmptyState>
        </Card>
      ) : (
        <Card className="shadow-soft gap-0 overflow-hidden py-0 ring-border">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/60 hover:bg-muted/60">
                <TableHead className="pl-5">Patient</TableHead>
                <TableHead>MRN</TableHead>
                <TableHead className="hidden md:table-cell">Insurance</TableHead>
                <TableHead className="hidden lg:table-cell">Last visit</TableHead>
                <TableHead className="pr-5">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.slice(0, SHOW).map((row) => (
                <TableRow key={row.patient.id} className="cursor-pointer" onClick={() => router.push(`/patients/${row.patient.id}`)}>
                  <TableCell className="py-3 pl-5">
                    {/* The link makes the row reachable by keyboard; the row click is for mouse and touch */}
                    <Link href={`/patients/${row.patient.id}`} className="rounded-md" onClick={(e) => e.stopPropagation()}>
                      <PatientIdentity given={row.patient.name.given} family={row.patient.name.family} name={row.name} age={row.age} ageLabel={formatAge(row.patient.birthDate)} gender={row.patient.gender} mpiId={row.patient.mpiId} />
                    </Link>
                  </TableCell>
                  <TableCell>
                    <span className="flex flex-col items-start gap-1">
                      <CodeChip>{row.mrn}</CodeChip>
                      {row.facilityCodes.length > 1 && <span className="text-[11px] text-muted-foreground">Seen at {row.facilityCodes.join(", ")}</span>}
                    </span>
                  </TableCell>
                  <TableCell className="hidden text-sm md:table-cell">{row.payerName ?? <span className="text-muted-foreground">Self-paying</span>}</TableCell>
                  <TableCell className="hidden text-sm text-muted-foreground lg:table-cell">{row.lastVisitAt ? formatDate(row.lastVisitAt) : "No visits yet"}</TableCell>
                  <TableCell className="pr-5">
                    <span className="flex flex-wrap gap-1.5">
                      {row.admitted && <StatusBadge tone="info">Admitted</StatusBadge>}
                      {row.hasAllergies && (
                        <StatusBadge tone="danger" dot={false}>
                          <TriangleAlert aria-hidden className="size-3" /> Allergy
                        </StatusBadge>
                      )}
                      {!row.admitted && !row.hasAllergies && <span className="text-xs text-faint-foreground">–</span>}
                    </span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <p className="border-t px-5 py-3 text-xs text-muted-foreground">
            {rows.length > SHOW ? `Showing ${SHOW} of ${rows.length}. Search to narrow the list.` : `${rows.length} ${rows.length === 1 ? "patient" : "patients"}`}
          </p>
        </Card>
      )}

      {!isHmo && query.length >= 3 && <GroupIndexPanel query={query} />}
    </>
  );
}
