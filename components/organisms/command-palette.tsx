"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Building2, LogOut, RotateCcw, Users } from "lucide-react";
import { getMyFacilities, setActiveFacility, signOut } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import { NAV } from "@/lib/nav";
import { can, canViewAllFacilities } from "@/lib/permissions";
import type { Practitioner } from "@/lib/types";
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator, CommandShortcut } from "@/components/ui/command";

/**
 * ⌘K / Ctrl K search: jump to any page your role can open, switch facility,
 * or run a demo action. Pages from later phases are listed but disabled.
 */
export function CommandPalette({ who, open, onOpenChange, onReset }: { who: Practitioner; open: boolean; onOpenChange: (open: boolean) => void; onReset: () => void }) {
  const router = useRouter();
  const { data: facilities = [] } = useData(() => getMyFacilities());

  // Keyboard shortcut: ⌘K on Mac, Ctrl K elsewhere
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        onOpenChange(!open);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  function run(action: () => void) {
    onOpenChange(false);
    action();
  }

  const pages = NAV.flatMap((group) => group.items).filter((item) => !item.resource || can(who, item.resource, "view"));
  const switchable = facilities.length > 1 || canViewAllFacilities(who.role);

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} title="Search Halvo HMS" description="Jump to a page or run an action">
      <Command>
        <CommandInput placeholder="Search pages and actions…" />
        <CommandList>
          <CommandEmpty>Nothing matches that.</CommandEmpty>
          <CommandGroup heading="Pages">
            {pages.map((item) => (
              <CommandItem key={item.href} value={item.label} disabled={!item.ready} onSelect={() => run(() => router.push(item.href))}>
                <item.icon /> {item.label}
                {!item.ready && <CommandShortcut>Soon</CommandShortcut>}
              </CommandItem>
            ))}
          </CommandGroup>
          {switchable && (
            <>
              <CommandSeparator />
              <CommandGroup heading="Switch facility">
                {canViewAllFacilities(who.role) && (
                  <CommandItem value="All facilities group view" onSelect={() => run(() => setActiveFacility("all"))}>
                    <Building2 /> All facilities (group view)
                  </CommandItem>
                )}
                {facilities.map((f) => (
                  <CommandItem key={f.id} value={`facility ${f.name}`} onSelect={() => run(() => setActiveFacility(f.id))}>
                    <Building2 /> {f.name}
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          )}
          <CommandSeparator />
          <CommandGroup heading="Demo">
            <CommandItem value="Switch role" onSelect={() => run(() => router.push("/"))}>
              <Users /> Switch role
            </CommandItem>
            <CommandItem value="Reset demo data" onSelect={() => run(onReset)}>
              <RotateCcw /> Reset demo data
            </CommandItem>
            <CommandItem
              value="Sign out"
              onSelect={() =>
                run(() => {
                  signOut();
                  router.push("/");
                })
              }
            >
              <LogOut /> Sign out
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
