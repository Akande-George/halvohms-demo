"use client";

import { useRouter } from "next/navigation";
import { signOut, staffName } from "@/lib/data";
import { levelLabel } from "@/lib/permissions";
import type { Practitioner } from "@/lib/types";
import { UserMenu } from "@/components/molecules/user-menu";

/** Connects the account menu to the demo: switch role, change hospital, reset and sign out. */
export function AccountMenu({ user, compact, onReset }: { user: Practitioner; compact?: boolean; onReset: () => void }) {
  const router = useRouter();
  return (
    <UserMenu
      compact={compact}
      person={{ given: user.name.given, family: user.name.family, name: staffName(user), email: user.email, roleLabel: levelLabel(user.role, user.accessLevel), twoFactor: user.twoFactorEnabled }}
      onSwitchRole={() => router.push("/")}
      onChangeHospital={() => router.push("/setup")}
      onReset={onReset}
      onSignOut={() => {
        signOut();
        router.push("/");
      }}
    />
  );
}
