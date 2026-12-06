import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { IconTile, type IconTone } from "@/components/atoms/icon-tile";

/** A big tappable shortcut with a coloured icon. Not-yet-built pages show "Soon". */
export function QuickActionTile({ label, description, href, icon, tone, ready }: { label: string; description: string; href: string; icon: LucideIcon; tone: IconTone; ready: boolean }) {
  const body = (
    <>
      <IconTile icon={icon} tone={tone} className="size-10" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-foreground">{label}</span>
        <span className="block truncate text-xs text-muted-foreground">{description}</span>
      </span>
      {!ready && <span className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-medium text-faint-foreground">Soon</span>}
    </>
  );
  const classes = "flex items-center gap-3 rounded-xl border bg-card p-3 text-left transition";
  if (!ready) {
    return (
      <div aria-disabled="true" title="Coming in a later phase" className={`${classes} opacity-80`}>
        {body}
      </div>
    );
  }
  return (
    <Link href={href} className={`${classes} hover:border-primary/40 hover:shadow-sm`}>
      {body}
    </Link>
  );
}
