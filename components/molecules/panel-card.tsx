import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils/cn";

/** A white rounded card with a title, optional description, and an optional "View all" link or action button. */
export function PanelCard({
  title,
  description,
  viewAll,
  action,
  className,
  children,
}: {
  title: string;
  description?: string;
  viewAll?: { href: string; label?: string };
  /** A button in the top right, e.g. "Show all" (used when there is no viewAll link) */
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Card className={cn("rise shadow-soft gap-0 py-0 ring-border", className)}>
      <CardHeader className="px-5 pt-5 pb-3">
        <CardTitle>
          <h2 className="text-base font-semibold tracking-tight">{title}</h2>
        </CardTitle>
        {description && <CardDescription className="text-xs">{description}</CardDescription>}
        {viewAll && (
          <CardAction>
            <Link href={viewAll.href} className="inline-flex items-center gap-1 rounded-md text-sm font-medium text-primary hover:text-primary-strong">
              {viewAll.label ?? "View all"} <ArrowRight aria-hidden className="size-3.5" />
            </Link>
          </CardAction>
        )}
        {!viewAll && action && <CardAction>{action}</CardAction>}
      </CardHeader>
      {children}
    </Card>
  );
}
