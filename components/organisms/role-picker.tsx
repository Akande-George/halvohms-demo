"use client";

import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { getAllFacilities, getDemoUsers, signInAs, staffName } from "@/lib/data";
import { ROLE_GROUPS, ROLE_TRY } from "@/lib/demo-roles";
import { useData, useSession } from "@/lib/hooks/use-data";
import { can, ROLE_LABELS } from "@/lib/permissions";
import type { Practitioner, RoleId } from "@/lib/types";
import { SectionLabel } from "@/components/atoms/section-label";
import { RoleCard } from "@/components/molecules/role-card";
import { Alert, AlertAction, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

const homeFor = (role: RoleId) => (can(role, "dashboard") ? "/dashboard" : "/tasks");

/** "Try the demo": one staff badge per role. Clicking a badge signs in as that person. */
export function RolePicker() {
  const router = useRouter();
  const { user } = useSession();
  const { data: people = [] } = useData(() => getDemoUsers());
  const { data: facilities = [] } = useData(() => getAllFacilities());

  // Short site labels for the badge: "ILR", "LAG", or "All sites" / "HMO"
  function sitesOf(person: Practitioner): string[] {
    if (person.role === "hmo-rep") return ["HMO"];
    if (person.facilityIds.length >= facilities.length) return ["All sites"];
    return person.facilityIds.map((id) => facilities.find((f) => f.id === id)?.code.replace("AIH-", "") ?? id);
  }

  function start(person: Practitioner) {
    signInAs(person.id);
    router.push(homeFor(person.role));
  }

  return (
    <div className="space-y-10">
      {user && (
        <Alert role="status" className="border-primary/25 bg-accent text-accent-foreground">
          <AlertDescription className="text-accent-foreground">
            You are signed in as <strong>{staffName(user)}</strong> ({ROLE_LABELS[user.role]}).
          </AlertDescription>
          <AlertAction className="top-1/2 -translate-y-1/2">
            <Button size="sm" onClick={() => router.push(homeFor(user.role))}>
              Continue <ArrowRight aria-hidden />
            </Button>
          </AlertAction>
        </Alert>
      )}

      {ROLE_GROUPS.map((group, groupIndex) => (
        <section key={group.label} aria-labelledby={`group-${groupIndex}`}>
          <SectionLabel as="h2" id={`group-${groupIndex}`} className="mb-3 text-xs">
            {group.label}
          </SectionLabel>
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {group.roles.map((role, i) => {
              const person = people.find((p) => p.role === role);
              if (!person) return null;
              return (
                <li key={role} className="rise" style={{ animationDelay: `${(groupIndex * 3 + i) * 40}ms` }}>
                  <RoleCard
                    roleLabel={ROLE_LABELS[role]}
                    blurb={ROLE_TRY[role]}
                    person={{ given: person.name.given, family: person.name.family, name: staffName(person), title: person.title }}
                    sites={sitesOf(person)}
                    onPick={() => start(person)}
                  />
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function RolePickerSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label="Loading roles">
      {Array.from({ length: 6 }, (_, i) => (
        <Skeleton key={i} className="h-44 rounded-xl" />
      ))}
    </div>
  );
}
