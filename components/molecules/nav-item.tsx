import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils/cn";

/** One menu entry. "Soon" items are shown greyed out so buyers can see what is coming. */
export function NavItem({ href, label, icon: Icon, active, ready, onNavigate }: { href: string; label: string; icon: LucideIcon; active: boolean; ready: boolean; onNavigate?: () => void }) {
  if (!ready) {
    return (
      <span aria-disabled="true" title="Coming in a later phase" className="flex items-center gap-2.5 rounded-md px-2 py-2 text-sm text-faint-foreground">
        <Icon aria-hidden className="size-4" strokeWidth={1.75} />
        <span className="flex-1">{label}</span>
        <span className="rounded bg-muted px-1.5 text-[10px] font-medium">Soon</span>
      </span>
    );
  }
  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex items-center gap-2.5 rounded-md px-2 py-2 text-sm transition-colors",
        active ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground" : "text-sidebar-foreground hover:bg-muted hover:text-foreground",
      )}
    >
      {active && <span aria-hidden className="absolute inset-y-1 -left-3 w-1 rounded-r bg-primary" />}
      <Icon aria-hidden className="size-4" strokeWidth={1.75} />
      {label}
    </Link>
  );
}
