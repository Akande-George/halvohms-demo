import { Suspense } from "react";
import { BrowserOnly } from "@/components/atoms/browser-only";
import { SectionLabel } from "@/components/atoms/section-label";
import { Brand } from "@/components/molecules/brand";
import { FacilityTree } from "@/components/organisms/facility-tree";
import { RolePicker, RolePickerSkeleton } from "@/components/organisms/role-picker";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/** "Try the demo": pick a role and go. */
export default function TryTheDemoPage() {
  return (
    <div className="chart-paper flex-1">
      <header className="border-b bg-card/80 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center px-4 md:px-6">
          <Brand />
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-10 md:px-6 md:py-14">
        <div className="grid gap-10 lg:grid-cols-[1fr_20rem] lg:items-end">
          <div>
            <p className="text-sm font-medium text-primary">Try the demo</p>
            <h1 className="mt-2 font-display text-4xl leading-[1.1] font-semibold tracking-tight text-foreground md:text-5xl">
              One record for every patient, across every facility in the group.
            </h1>
            <p className="mt-4 max-w-xl text-base text-muted-foreground">
              Pick a staff member below to see the hospital through their eyes. Each role only sees what it is allowed to. The data is made up and
              stays in your browser, so try anything.
            </p>
          </div>
          <Card className="gap-1 px-4">
            <SectionLabel className="text-xs">Al-Iradat Health Group</SectionLabel>
            <Suspense fallback={<Skeleton className="h-36" />}>
              <BrowserOnly>
                <FacilityTree />
              </BrowserOnly>
            </Suspense>
          </Card>
        </div>

        <div className="mt-12">
          <Suspense fallback={<RolePickerSkeleton />}>
            <BrowserOnly>
              <RolePicker />
            </BrowserOnly>
          </Suspense>
        </div>
      </main>
    </div>
  );
}
