"use client";

import { ChevronsUpDown, Hospital, LogOut, RotateCcw, ShieldCheck, Users } from "lucide-react";
import { BrandMark } from "@/components/atoms/brand-mark";
import { InitialsAvatar } from "@/components/atoms/initials-avatar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils/cn";

export interface UserMenuPerson {
  given: string;
  family: string;
  name: string;
  email: string;
  roleLabel: string;
  twoFactor: boolean;
}

/**
 * The signed-in person, as a card at the bottom of the sidebar (or just the
 * avatar on tablets). Opens a menu: switch role, change hospital, reset, sign out.
 */
export function UserMenu({
  person,
  compact = false,
  onSwitchRole,
  onChangeHospital,
  onReset,
  onSignOut,
}: {
  person: UserMenuPerson;
  compact?: boolean;
  onSwitchRole: () => void;
  onChangeHospital: () => void;
  onReset: () => void;
  onSignOut: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Account menu for ${person.name}`}
        className={cn(
          "flex items-center gap-2.5 rounded-xl text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
          compact ? "p-0.5" : "w-full border bg-card p-2.5 shadow-soft hover:border-input",
        )}
      >
        <InitialsAvatar given={person.given} family={person.family} className={compact ? "size-9" : "size-9"} />
        {!compact && (
          <>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-sm font-semibold text-foreground">{person.name}</span>
              <span className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                {person.roleLabel}
                {person.twoFactor && <ShieldCheck aria-label="Two-step sign-in is on" className="size-3 shrink-0 text-success-foreground" />}
              </span>
            </span>
            <ChevronsUpDown aria-hidden className="size-4 shrink-0 text-faint-foreground" />
          </>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent side={compact ? "bottom" : "top"} align={compact ? "end" : "start"} className="w-72 rounded-xl p-1.5">
        <DropdownMenuLabel className="flex items-center gap-2.5 px-2 py-2 font-normal">
          <InitialsAvatar given={person.given} family={person.family} />
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-sm font-semibold text-foreground">{person.name}</span>
            <span className="block truncate text-xs text-muted-foreground">{person.email}</span>
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem onSelect={onSwitchRole}>
            <Users /> Switch role
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onChangeHospital}>
            <Hospital /> Change hospital name
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onReset}>
            <RotateCcw /> Reset demo data
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onSignOut}>
          <LogOut /> Sign out
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <div className="flex items-center justify-between px-2 py-1.5 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5 font-semibold text-foreground">
            <BrandMark className="size-5 rounded-md" /> Halvo HMS
          </span>
          <span>Demo · fake data</span>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
