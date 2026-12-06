import { Suspense } from "react";
import { BrowserOnly } from "@/components/browser-only";
import { FacilityTree } from "@/components/demo/facility-tree";
import { RolePicker, RolePickerSkeleton } from "@/components/demo/role-picker";
import { Brand } from "@/components/shell/brand";
import { Skeleton } from "@/components/ui/states";

/** "Try the demo": pick a role and go. */
export default function TryTheDemoPage() {
  return (
    <div className="chart-paper flex-1">
      <header className="border-b border-line bg-surface/80 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center px-4 md:px-6">
          <Brand />
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-10 md:px-6 md:py-14">
        <div className="grid gap-10 lg:grid-cols-[1fr_20rem] lg:items-end">
          <div>
            <p className="text-sm font-medium text-brand">Try the demo</p>
            <h1 className="mt-2 font-display text-4xl leading-[1.1] font-semibold tracking-tight text-ink md:text-5xl">
              One record for every patient, across every facility in the group.
            </h1>
            <p className="mt-4 max-w-xl text-base text-ink-soft">
              Pick a staff member below to see the hospital through their eyes. Each role only sees what it is allowed to. The data is made up and
              stays in your browser, so try anything.
            </p>
          </div>
          <div className="rounded-xl border border-line bg-surface p-4">
            <p className="mb-1 text-xs font-semibold tracking-wider text-ink-faint uppercase">Al-Iradat Health Group</p>
            <Suspense fallback={<Skeleton className="h-36" />}>
              <BrowserOnly>
                <FacilityTree />
              </BrowserOnly>
            </Suspense>
          </div>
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
