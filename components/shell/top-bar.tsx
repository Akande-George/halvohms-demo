"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut, Menu, ShieldCheck, Users } from "lucide-react";
import { signOut, staffName } from "@/lib/data";
import { ROLE_LABELS } from "@/lib/permissions";
import type { Practitioner, Session } from "@/lib/types";
import { FacilitySwitcher } from "./facility-switcher";

function initials(user: Practitioner): string {
  return `${user.name.given[0]}${user.name.family[0]}`.toUpperCase();
}

export function TopBar({ user, session, onMenu }: { user: Practitioner; session: Session; onMenu: () => void }) {
  const router = useRouter();

  function handleSignOut() {
    signOut();
    router.push("/");
  }

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-line bg-surface/95 px-4 backdrop-blur md:px-6">
      <button type="button" onClick={onMenu} className="rounded p-1.5 text-ink-soft hover:bg-sunken lg:hidden" aria-label="Open menu">
        <Menu className="size-5" />
      </button>

      <FacilitySwitcher role={user.role} session={session} />

      <div className="ml-auto flex items-center gap-1 md:gap-3">
        <div className="hidden items-center gap-2.5 sm:flex">
          <span aria-hidden className="grid size-8 place-items-center rounded-full bg-brand-tint text-xs font-semibold text-brand-strong">
            {initials(user)}
          </span>
          <div className="leading-tight">
            <p className="text-sm font-medium text-ink">{staffName(user)}</p>
            <p className="flex items-center gap-1 text-xs text-ink-soft">
              {ROLE_LABELS[user.role]}
              {user.twoFactorEnabled && (
                <span className="inline-flex items-center gap-0.5 text-ok" title="Two-factor sign-in is on">
                  <ShieldCheck aria-hidden className="size-3" /> 2FA
                </span>
              )}
            </p>
          </div>
        </div>
        <Link href="/" className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm text-ink-soft hover:bg-sunken hover:text-ink">
          <Users aria-hidden className="size-4" />
          <span className="hidden md:inline">Switch role</span>
        </Link>
        <button type="button" onClick={handleSignOut} className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm text-ink-soft hover:bg-sunken hover:text-ink">
          <LogOut aria-hidden className="size-4" />
          <span className="hidden md:inline">Sign out</span>
        </button>
      </div>
    </header>
  );
}
