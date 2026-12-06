import { Suspense } from "react";
import { BrowserOnly } from "@/components/atoms/browser-only";
import { HospitalSetup } from "@/components/organisms/hospital-setup";
import { StartSkeleton } from "@/components/organisms/role-picker";
import { StartLayout } from "@/components/templates/start-layout";

/** Change the hospital the demo is built for. */
export default function SetupPage() {
  return (
    <StartLayout>
      <Suspense fallback={<StartSkeleton />}>
        <BrowserOnly>
          <HospitalSetup redirectTo="/" />
        </BrowserOnly>
      </Suspense>
    </StartLayout>
  );
}
