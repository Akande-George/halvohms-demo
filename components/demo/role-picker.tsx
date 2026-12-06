"use client";

import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { getAllFacilities, getDemoUsers, signInAs, staffName } from "@/lib/data";
import { ROLE_GROUPS, ROLE_TRY } from "@/lib/demo-roles";
import { useData, useSession } from "@/lib/hooks/use-data";
import { can, ROLE_LABELS } from "@/lib/permissions";
import type { Practitioner, RoleId } from "@/lib/types";
import { Code } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/states";

const homeFor = (role: RoleId) => (can(role, "dashboard") ? "/dashboard" : "/tasks");

/** "Try the demo": one staff badge per role. Clicking a badge signs in as that person. */
export function RolePicker() {
  const router = useRouter();
  const { user } = useSession();
  const { data: people = [] } = useData(() => getDemoUsers());
  const { data: facilities = [] } = useData(() => getAllFacilities());
  const codeOf = (id: string) => facilities.find((f) => f.id === id)?.code.replace("AIH-", "") ?? id;

  function start(person: Practitioner) {
    signInAs(person.id);
    router.push(homeFor(person.role));
  }

  return (
    <div className="space-y-10">
      {user && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-brand/25 bg-brand-tint px-4 py-3">
          <p className="text-sm text-brand-strong">
            You are signed in as <strong>{staffName(user)}</strong> ({ROLE_LABELS[user.role]}).
          </p>
          <Button size="sm" onClick={() => router.push(homeFor(user.role))}>
            Continue <ArrowRight aria-hidden className="size-4" />
          </Button>
        </div>
      )}

      {ROLE_GROUPS.map((group, groupIndex) => (
        <section key={group.label} aria-labelledby={`group-${groupIndex}`}>
          <h2 id={`group-${groupIndex}`} className="mb-3 text-xs font-semibold tracking-wider text-ink-faint uppercase">
            {group.label}
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {group.roles.map((role, i) => {
              const person = people.find((p) => p.role === role);
              if (!person) return null;
              return (
                <li key={role} className="rise" style={{ animationDelay: `${(groupIndex * 3 + i) * 40}ms` }}>
                  <button
                    type="button"
                    onClick={() => start(person)}
                    className="group relative flex h-full w-full flex-col rounded-xl border border-line bg-surface p-5 pt-7 text-left shadow-[0_1px_0_rgb(18_32_31/0.04)] transition hover:-translate-y-0.5 hover:border-brand/50 hover:shadow-md"
                  >
                    {/* The lanyard slot makes each card read as a staff ID badge */}
                    <span aria-hidden className="absolute top-2.5 left-1/2 h-1.5 w-10 -translate-x-1/2 rounded-full bg-sunken ring-1 ring-line" />
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-base font-semibold text-ink">{ROLE_LABELS[role]}</span>
                      <ArrowRight aria-hidden className="size-4 text-ink-faint transition group-hover:translate-x-0.5 group-hover:text-brand" />
                    </span>
                    <span className="mt-1.5 flex-1 text-sm text-ink-soft">{ROLE_TRY[role]}</span>
                    <span className="mt-4 flex items-center gap-3 border-t border-dashed border-line pt-3">
                      <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-tint text-xs font-semibold text-brand-strong">
                        {person.name.given[0]}
                        {person.name.family[0]}
                      </span>
                      <span className="min-w-0 flex-1 leading-tight">
                        <span className="block truncate text-sm font-medium text-ink">{staffName(person)}</span>
                        <span className="block truncate text-xs text-ink-soft">{person.title}</span>
                      </span>
                      <span className="flex shrink-0 gap-1">
                        {person.role === "hmo-rep" ? (
                          <Code>HMO</Code>
                        ) : person.facilityIds.length >= facilities.length ? (
                          <Code>All sites</Code>
                        ) : (
                          person.facilityIds.map((id) => <Code key={id}>{codeOf(id)}</Code>)
                        )}
                      </span>
                    </span>
                  </button>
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
