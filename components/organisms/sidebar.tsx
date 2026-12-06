"use client";

import { usePathname } from "next/navigation";
import { SectionLabel } from "@/components/atoms/section-label";
import { Brand } from "@/components/molecules/brand";
import { NavItem } from "@/components/molecules/nav-item";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { NAV } from "@/lib/nav";
import { can } from "@/lib/permissions";
import type { RoleId } from "@/lib/types";

/** The menu itself, built from the permission map: a role only sees what it may open. */
function SidebarNav({ role, onNavigate }: { role: RoleId; onNavigate?: () => void }) {
  const pathname = usePathname();
  const groups = NAV.map((group) => ({ ...group, items: group.items.filter((item) => can(role, item.resource, "view")) })).filter((g) => g.items.length > 0);
  return (
    <nav className="flex-1 overflow-y-auto px-3 py-4">
      {groups.map((group) => (
        <div key={group.label} className="mb-5">
          <SectionLabel className="mb-1.5 px-2">{group.label}</SectionLabel>
          <ul className="space-y-0.5">
            {group.items.map((item) => (
              <li key={item.href}>
                <NavItem
                  href={item.href}
                  label={item.label}
                  icon={item.icon}
                  ready={item.ready}
                  active={pathname === item.href || pathname.startsWith(`${item.href}/`)}
                  onNavigate={onNavigate}
                />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/**
 * Left menu. Always visible on wide screens; on tablets it slides in
 * from the left as a shadcn Sheet when the menu button is pressed.
 */
export function Sidebar({ role, open, onOpenChange }: { role: RoleId; open: boolean; onOpenChange: (open: boolean) => void }) {
  const home = can(role, "dashboard") ? "/dashboard" : "/tasks";
  return (
    <>
      <aside aria-label="Main menu" className="hidden w-64 shrink-0 flex-col border-r bg-sidebar lg:flex">
        <div className="flex h-16 items-center border-b px-4">
          <Brand href={home} />
        </div>
        <SidebarNav role={role} />
      </aside>

      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="left" className="w-72 gap-0 bg-sidebar p-0 sm:max-w-72">
          <SheetTitle className="sr-only">Main menu</SheetTitle>
          <SheetDescription className="sr-only">Pages you can open with this role</SheetDescription>
          <div className="flex h-16 items-center border-b px-4">
            <Brand href={home} />
          </div>
          <SidebarNav role={role} onNavigate={() => onOpenChange(false)} />
        </SheetContent>
      </Sheet>
    </>
  );
}
