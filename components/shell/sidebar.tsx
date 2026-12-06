"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { can } from "@/lib/permissions";
import { NAV } from "@/lib/nav";
import type { RoleId } from "@/lib/types";
import { Brand } from "./brand";

/**
 * Left menu built from the permission map: a role only sees what it can open.
 * On wide screens it is always visible; on tablets it slides in from the left.
 */
export function Sidebar({ role, open, onClose }: { role: RoleId; open: boolean; onClose: () => void }) {
  const pathname = usePathname();
  const groups = NAV.map((group) => ({ ...group, items: group.items.filter((item) => can(role, item.resource, "view")) })).filter((g) => g.items.length > 0);

  return (
    <>
      {/* Dim the page behind the menu on small screens */}
      {open && <div aria-hidden className="fixed inset-0 z-30 bg-ink/30 lg:hidden" onClick={onClose} />}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-line bg-surface transition-transform lg:static lg:z-auto lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}
        aria-label="Main menu"
      >
        <div className="flex h-14 items-center justify-between border-b border-line px-4">
          <Brand href={can(role, "dashboard") ? "/dashboard" : "/tasks"} />
          <button type="button" onClick={onClose} className="rounded p-1 text-ink-soft hover:bg-sunken lg:hidden" aria-label="Close menu">
            <X className="size-5" />
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 py-4">
          {groups.map((group) => (
            <div key={group.label} className="mb-5">
              <p className="mb-1.5 px-2 text-[11px] font-semibold tracking-wider text-ink-faint uppercase">{group.label}</p>
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                  if (!item.ready) {
                    return (
                      <li key={item.href}>
                        <span aria-disabled="true" title="Coming in a later phase" className="flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm text-ink-faint">
                          <Icon aria-hidden className="size-4" strokeWidth={1.75} />
                          <span className="flex-1">{item.label}</span>
                          <span className="rounded bg-sunken px-1.5 text-[10px] font-medium">Soon</span>
                        </span>
                      </li>
                    );
                  }
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={onClose}
                        aria-current={active ? "page" : undefined}
                        className={`relative flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm transition-colors ${active ? "bg-brand-tint font-medium text-brand-strong" : "text-ink-soft hover:bg-sunken hover:text-ink"}`}
                      >
                        {active && <span aria-hidden className="absolute inset-y-1 -left-3 w-1 rounded-r bg-brand" />}
                        <Icon aria-hidden className="size-4" strokeWidth={1.75} />
                        {item.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
      </aside>
    </>
  );
}
