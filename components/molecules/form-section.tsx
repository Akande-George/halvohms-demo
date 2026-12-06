import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";

/** A titled white card that groups related form fields. */
export function FormSection({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <Card className="shadow-soft gap-0 p-5 ring-border md:p-6">
      <h2 className="text-base font-semibold tracking-tight text-foreground">{title}</h2>
      {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
      <div className="mt-5 grid gap-4 sm:grid-cols-2">{children}</div>
    </Card>
  );
}
