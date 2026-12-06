import type { ReactNode } from "react";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils/cn";

/** A shadcn Card with a ruled header: the frame used by every dashboard panel. */
export function PanelCard({ title, description, action, className, children }: { title: string; description?: string; action?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <Card className={cn("rise gap-0 py-0", className)}>
      <CardHeader className="border-b py-3">
        <CardTitle>
          <h2 className="text-sm font-semibold">{title}</h2>
        </CardTitle>
        {description && <CardDescription className="text-xs">{description}</CardDescription>}
        {action}
      </CardHeader>
      {children}
    </Card>
  );
}
