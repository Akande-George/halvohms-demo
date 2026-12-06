"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, Siren, UserPlus } from "lucide-react";
import { addPatientToFacility, getFacility, searchGroupIndex } from "@/lib/data";
import { useData, useSession } from "@/lib/hooks/use-data";
import { can, canBreakGlass } from "@/lib/permissions";
import { CodeChip } from "@/components/atoms/code-chip";
import { InitialsAvatar } from "@/components/atoms/initials-avatar";
import { PanelCard } from "@/components/molecules/panel-card";
import { Button } from "@/components/ui/button";

/**
 * "Registered at another facility?" The group's master patient index finds
 * the same person elsewhere. Front desk can add them here (same MPI id, new
 * MRN); clinicians can open the record with emergency access.
 */
export function GroupIndexPanel({ query }: { query: string }) {
  const router = useRouter();
  const { user, session } = useSession();
  const { data: matches = [] } = useData(() => searchGroupIndex(query), [query]);
  if (!user || !session || matches.length === 0) return null;

  const scope = session.activeFacility;
  const canRegisterHere = can(user.role, "patients", "update") && scope !== "all";
  const here = scope !== "all" ? getFacility(scope).name : null;

  return (
    <PanelCard title="Found at other facilities" description="Same person, same MPI id. Only identity is shown until they are registered here." className="mt-6">
      <ul className="divide-y border-t">
        {matches.map((m) => (
          <li key={m.patientId} className="flex flex-wrap items-center gap-3 px-5 py-3">
            <InitialsAvatar given={m.name.split(" ")[0]} family={m.name.split(" ").pop() ?? ""} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-foreground">{m.name}</p>
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                <CodeChip>{m.mpiId}</CodeChip> Born {m.birthYear} · phone ending {m.phoneEnding}
                <span className="inline-flex items-center gap-1">
                  <Building2 aria-hidden className="size-3" /> {m.facilityNames.join(", ")}
                </span>
              </p>
            </div>
            {canRegisterHere && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  addPatientToFacility(m.patientId, scope);
                  router.push(`/patients/${m.patientId}`);
                }}
              >
                <UserPlus aria-hidden /> Register at {here}
              </Button>
            )}
            {canBreakGlass(user.role) && (
              <Button size="sm" variant="outline" className="border-destructive/30 text-destructive-foreground hover:bg-destructive-tint" asChild>
                <Link href={`/patients/${m.patientId}`}>
                  <Siren aria-hidden /> Emergency access
                </Link>
              </Button>
            )}
          </li>
        ))}
      </ul>
    </PanelCard>
  );
}
