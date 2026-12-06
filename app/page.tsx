import { Suspense } from "react";
import { BrowserOnly } from "@/components/atoms/browser-only";
import { DemoStart } from "@/components/organisms/demo-start";
import { StartSkeleton } from "@/components/organisms/role-picker";
import { StartLayout } from "@/components/templates/start-layout";

/** Start page: set up the demo for your hospital, then pick a role. */
export default function StartPage() {
  return (
    <StartLayout>
      <Suspense fallback={<StartSkeleton />}>
        <BrowserOnly>
          <DemoStart />
        </BrowserOnly>
      </Suspense>
    </StartLayout>
  );
}
