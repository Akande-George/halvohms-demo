"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut, Menu, Users } from "lucide-react";
import { getMyFacilities, setActiveFacility, signOut, staffName } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import { canViewAllFacilities, ROLE_LABELS } from "@/lib/permissions";
import type { Practitioner, Session } from "@/lib/types";
import { InitialsAvatar } from "@/components/atoms/initials-avatar";
import { FacilityPicker } from "@/components/molecules/facility-picker";
import { UserChip } from "@/components/molecules/user-chip";
import { Button } from "@/components/ui/button";

/** Bar across the top: menu button (tablets), facility switcher, who you are, switch role and sign out. */
export function TopBar({ user, session, onMenu }: { user: Practitioner; session: Session; onMenu: () => void }) {
  const router = useRouter();
  const { data: facilities = [] } = useData(() => getMyFacilities());

  function handleSignOut() {
    signOut();
    router.push("/");
  }

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b bg-card/95 px-4 backdrop-blur md:px-6">
      <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open menu" onClick={onMenu}>
        <Menu className="size-5" />
      </Button>

      <FacilityPicker
        options={facilities.map((f) => ({ id: f.id, name: f.name, code: f.code }))}
        value={session.activeFacility}
        allowAll={canViewAllFacilities(user.role)}
        onChange={setActiveFacility}
      />

      <div className="ml-auto flex items-center gap-1 md:gap-2">
        {/* Full name and role on wide screens; just the initials on tablets, so the bar never wraps */}
        <div className="mr-2 hidden xl:block">
          <UserChip given={user.name.given} family={user.name.family} name={staffName(user)} roleLabel={ROLE_LABELS[user.role]} twoFactor={user.twoFactorEnabled} />
        </div>
        <span className="mr-1 hidden sm:block xl:hidden" title={`${staffName(user)}, ${ROLE_LABELS[user.role]}`}>
          <InitialsAvatar given={user.name.given} family={user.name.family} className="size-8" />
        </span>
        <Button variant="ghost" asChild aria-label="Switch role">
          <Link href="/">
            <Users aria-hidden />
            <span className="hidden lg:inline">Switch role</span>
          </Link>
        </Button>
        <Button variant="ghost" onClick={handleSignOut} aria-label="Sign out">
          <LogOut aria-hidden />
          <span className="hidden lg:inline">Sign out</span>
        </Button>
      </div>
    </header>
  );
}
