"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Building2 } from "lucide-react";
import {
  getAllFacilities,
  getDemoUsers,
  getHospitalProfile,
  signInAs,
  staffName, deskLabel } from "@/lib/data";
import { LEVEL_TRY, ROLE_GROUPS, ROLE_TRY } from "@/lib/demo-roles";
import { useData, useSession } from "@/lib/hooks/use-data";
import { can, levelLabel, personLabel } from "@/lib/permissions";
import type { Practitioner, RoleId } from "@/lib/types";
import { SectionLabel } from "@/components/atoms/section-label";
import { RoleRow } from "@/components/molecules/role-row";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

const LEVEL_ORDER = { staff: 0, senior: 1, head: 2 } as const;

const homeFor = (role: RoleId) =>
  can(role, "dashboard") ? "/dashboard" : "/tasks";

/** "Where to?": one row per role. Clicking a row signs in as that staff member. */
export function RolePicker() {
  const router = useRouter();
  const { user } = useSession();
  const { data: hospital } = useData(() => getHospitalProfile());
  const { data: people = [] } = useData(() => getDemoUsers());
  const { data: facilities = [] } = useData(() => getAllFacilities());

  // Short site labels: "ILR", "LAG", or "All sites" / "HMO"
  function sitesOf(person: Practitioner): string[] {
    if (person.role === "hmo-rep") return ["HMO"];
    if (person.facilityIds.length >= facilities.length) return ["All sites"];
    return person.facilityIds.map(
      (id) =>
        facilities
          .find((f) => f.id === id)
          ?.code.split("-")
          .pop() ?? id,
    );
  }

  function start(person: Practitioner) {
    signInAs(person.id);
    router.push(homeFor(person.role));
  }

  return (
    <div className="rise">
      <div className="text-center">
        <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
          Where to?
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
          Choose who you will be at{" "}
          <strong className="font-semibold text-foreground">
            {hospital?.name}
          </strong>
          . Each role sees only what it is allowed to.
        </p>
        <p className="mt-3 inline-flex flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-full border bg-card px-3 py-1 text-xs text-muted-foreground shadow-soft">
          <Building2 aria-hidden className="size-3.5 text-primary" />
          {facilities.length} facilities:{" "}
          {facilities.map((f) => f.address.city).join(", ")}
          <span aria-hidden>·</span>
          <Link
            href="/setup"
            className="font-medium text-primary hover:underline"
          >
            Change hospital
          </Link>
        </p>
      </div>

      {user && (
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/20 bg-accent px-4 py-3">
          <p className="text-sm text-accent-foreground">
            You are signed in as <strong>{staffName(user)}</strong> (
            {levelLabel(user.role, user.accessLevel)}).
          </p>
          <Button size="sm" onClick={() => router.push(homeFor(user.role))}>
            Continue <ArrowRight aria-hidden />
          </Button>
        </div>
      )}

      <div className="mt-8 space-y-8">
        {ROLE_GROUPS.map((group, groupIndex) => (
          <section key={group.label} aria-labelledby={`group-${groupIndex}`}>
            <SectionLabel
              as="h2"
              id={`group-${groupIndex}`}
              className="mb-2.5 px-1"
            >
              {group.label}
            </SectionLabel>
            <ul className="space-y-2">
              {group.roles.flatMap((role) =>
                // A role can have more than one sign-in, e.g. a staff nurse and the Matron. Ordinary level first.
                people
                  .filter((p) => p.role === role)
                  .sort(
                    (a, b) =>
                      LEVEL_ORDER[a.accessLevel ?? "staff"] -
                        LEVEL_ORDER[b.accessLevel ?? "staff"] ||
                      // Outpatient front desk before a departmental one
                      Number(a.deskType === "departmental") -
                        Number(b.deskType === "departmental") ||
                      // Medical officer, then Medical Director, then a resident
                      Number(a.grade === "resident") -
                        Number(b.grade === "resident") ||
                      Number(!!a.medicalDirectorOf) -
                        Number(!!b.medicalDirectorOf),
                  )
                  .map((person) => (
                    <li key={person.id}>
                      <RoleRow
                        roleLabel={
                          deskLabel(person) ?? personLabel(person)
                        }
                        blurb={
                          (person.accessLevel &&
                            LEVEL_TRY[`${role}:${person.accessLevel}`]) ||
                          (person.deskType &&
                            LEVEL_TRY[`${role}:${person.deskType}`]) ||
                          (person.grade === "resident" &&
                            LEVEL_TRY[`${role}:resident`]) ||
                          (person.medicalDirectorOf &&
                            LEVEL_TRY[`${role}:medical-director`]) ||
                          ROLE_TRY[role]
                        }
                        person={{
                          given: person.name.given,
                          family: person.name.family,
                          name: staffName(person),
                          title: person.title,
                        }}
                        sites={sitesOf(person)}
                        onPick={() => start(person)}
                      />
                    </li>
                  )),
              )}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

export function StartSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading">
      <Skeleton className="mx-auto h-9 w-56" />
      <Skeleton className="mx-auto mb-8 h-5 w-80" />
      {Array.from({ length: 6 }, (_, i) => (
        <Skeleton key={i} className="h-[76px] rounded-xl" />
      ))}
    </div>
  );
}
