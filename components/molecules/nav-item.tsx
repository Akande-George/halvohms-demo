import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { CountBadge } from "@/components/atoms/count-badge";
import { cn } from "@/lib/utils/cn";

/** One menu entry, with an optional count. "Soon" items are greyed out so buyers can see what is coming. */
export function NavItem({ href, label, icon: Icon, active, ready, count = 0, onNavigate }: { href: string; label: string; icon: LucideIcon; active: boolean; ready: boolean; count?: number; onNavigate?: () => void }) {
  if (!ready) {
    return (
      <span aria-disabled="true" title="Coming in a later phase" className="flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm text-faint-foreground">
        <Icon aria-hidden className="size-[18px]" strokeWidth={1.75} />
        <span className="flex-1 truncate">{label}</span>
        <span className="rounded-md bg-muted px-1.5 text-[10px] font-medium">Soon</span>
      </span>
    );
  }
  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm transition-colors",
        active ? "bg-card font-semibold text-foreground shadow-soft ring-1 ring-border" : "text-sidebar-foreground hover:bg-card/70 hover:text-foreground",
      )}
    >
      <Icon aria-hidden className={cn("size-[18px]", active ? "text-primary" : "text-faint-foreground")} strokeWidth={1.75} />
      <span className="flex-1 truncate">{label}</span>
      <CountBadge count={count} />
    </Link>
  );
}
