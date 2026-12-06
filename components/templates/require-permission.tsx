"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ShieldAlert } from "lucide-react";
import { useSession } from "@/lib/hooks/use-data";
import { can, ROLE_LABELS, type Action, type Resource } from "@/lib/permissions";
import { EmptyState } from "@/components/molecules/empty-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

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
    <Card className="mx-auto mt-10 max-w-md items-center pb-8">
      <EmptyState icon={ShieldAlert} title="This page is not for your role">
        {ROLE_LABELS[user.role]} accounts cannot open it. In the real system this attempt would also be logged.
      </EmptyState>
      <Button variant="outline" asChild>
        <Link href={home}>Go to my home page</Link>
      </Button>
    </Card>
  );
}
