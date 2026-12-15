"use client";

import { usePathname } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { getDashboardStats, getHospitalProfile, getUnreadAnnouncementCount, getUnreadMessageCount, type DashboardStats } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import { NAV } from "@/lib/nav";
import { can } from "@/lib/permissions";
import type { FacilityScope, Practitioner } from "@/lib/types";
import { SectionLabel } from "@/components/atoms/section-label";
import { Brand } from "@/components/molecules/brand";
import { NavItem } from "@/components/molecules/nav-item";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { AccountMenu } from "./account-menu";

/** Live counts shown next to menu items (only for pages that exist). */
const COUNTS: Record<string, (s: DashboardStats) => number> = {
  "/tasks": (s) => s.openTasks,
  "/queue": (s) => s.inQueue,
  "/lab": (s) => s.labPending,
  "/imaging": (s) => s.imagingPending,
  "/pharmacy": (s) => s.prescriptionsPending,
  "/insurance": (s) => s.claimsByStatus.submitted + s.claimsByStatus.queried,
};

function SidebarBody({ user, scope, onNavigate, onReset }: { user: Practitioner; scope: FacilityScope; onNavigate?: () => void; onReset: () => void }) {
  const pathname = usePathname();
  const { data: hospital } = useData(() => getHospitalProfile());
  // Counts are a nice extra: if this role cannot read the stats, just show none
  const { data: stats } = useData(() => (can(user, "dashboard") ? getDashboardStats(scope) : null), [scope, user.role]);
  // Unread chat messages are not part of the dashboard stats, so they are read on their own
  const { data: unreadMessages } = useData(() => (can(user, "messages", "view") ? getUnreadMessageCount(scope) : 0), [user.role, scope]);
  const { data: unreadNotices } = useData(() => (can(user, "announcements", "view") ? getUnreadAnnouncementCount(scope) : 0), [user.role, scope]);
  const home = can(user, "dashboard") ? "/dashboard" : "/tasks";
  const groups = NAV.map((group) => ({ ...group, items: group.items.filter((item) => !item.resource || can(user, item.resource, "view")) })).filter((g) => g.items.length > 0);
  // The most specific link wins, so /wards/round lights up "Ward rounds" and not "Wards and beds" too
  const activeHref = groups
    .flatMap((g) => g.items.map((i) => i.href))
    .filter((href) => pathname === href || pathname.startsWith(`${href}/`))
    .sort((a, b) => b.length - a.length)[0];

  return (
    <div className="flex h-full flex-col">
      <div className="px-4 pt-5 pb-4">
        <Brand href={home} title={hospital?.name ?? "Halvo HMS"} subtitle="Powered by Halvo HMS" />
      </div>

      <nav aria-label="Main menu" className="flex-1 overflow-y-auto px-3 pb-4">
        {groups.map((group, index) => (
          <Collapsible key={group.label} defaultOpen className="mb-3">
            {/* The first group (Overview) has no heading, like a "Home" block */}
            {index > 0 && (
              <CollapsibleTrigger className="group/trigger flex w-full items-center justify-between rounded-md px-2.5 py-1.5 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                <SectionLabel>{group.label}</SectionLabel>
                <ChevronDown aria-hidden className="size-3.5 text-faint-foreground transition group-data-[state=closed]/trigger:-rotate-90" />
              </CollapsibleTrigger>
            )}
            <CollapsibleContent>
              <ul className="space-y-0.5">
                {group.items.map((item) => (
                  <li key={item.href}>
                    <NavItem
                      href={item.href}
                      label={item.label}
                      icon={item.icon}
                      ready={item.ready}
                      count={item.href === "/messages" ? (unreadMessages ?? 0) : item.href === "/announcements" ? (unreadNotices ?? 0) : item.ready && stats ? (COUNTS[item.href]?.(stats) ?? 0) : 0}
                      active={item.href === activeHref}
                      onNavigate={onNavigate}
                    />
                  </li>
                ))}
              </ul>
            </CollapsibleContent>
          </Collapsible>
        ))}
      </nav>

      <div className="border-t px-3 py-3">
        <AccountMenu user={user} onReset={onReset} />
      </div>
    </div>
  );
}

/**
 * Left menu, built from the permission map. Always visible on wide screens;
 * on tablets it slides in from the left as a shadcn Sheet.
 */
export function Sidebar({ user, scope, open, onOpenChange, onReset }: { user: Practitioner; scope: FacilityScope; open: boolean; onOpenChange: (open: boolean) => void; onReset: () => void }) {
  return (
    <>
      <aside className="hidden h-full w-[17rem] shrink-0 border-r bg-sidebar lg:block">
        <SidebarBody user={user} scope={scope} onReset={onReset} />
      </aside>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="left" className="w-[17rem] gap-0 bg-sidebar p-0 sm:max-w-[17rem]">
          <SheetTitle className="sr-only">Main menu</SheetTitle>
          <SheetDescription className="sr-only">Pages you can open with this role</SheetDescription>
          <SidebarBody user={user} scope={scope} onNavigate={() => onOpenChange(false)} onReset={onReset} />
        </SheetContent>
      </Sheet>
    </>
  );
}
