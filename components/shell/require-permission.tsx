"use client";

import type { ReactNode } from "react";
import { ShieldAlert } from "lucide-react";
import { useSession } from "@/lib/hooks/use-data";
import { can, ROLE_LABELS, type Action, type Resource } from "@/lib/permissions";
import { ButtonLink } from "@/components/ui/button";

/**
 * Wrap a page with this to block roles that may not use it.
 * (The data layer checks again, so this is about a clear message, not the only lock.)
 */
export function RequirePermission({ resource, action = "view", children }: { resource: Resource; action?: Action; children: ReactNode }) {
  const { user } = useSession();
  if (!user) return null;
  if (can(user.role, resource, action)) return children;
  const home = can(user.role, "dashboard") ? "/dashboard" : "/tasks";
  return (
    <div className="mx-auto mt-10 max-w-md rounded-lg border border-line bg-surface p-6 text-center">
      <ShieldAlert aria-hidden className="mx-auto size-9 text-danger" strokeWidth={1.5} />
      <h1 className="mt-3 text-lg font-semibold">This page is not for your role</h1>
      <p className="mt-1 text-sm text-ink-soft">
        {ROLE_LABELS[user.role]} accounts cannot open it. In the real system this attempt would also be logged.
      </p>
      <ButtonLink href={home} variant="secondary" className="mt-5">
        Go to my home page
      </ButtonLink>
    </div>
  );
}
