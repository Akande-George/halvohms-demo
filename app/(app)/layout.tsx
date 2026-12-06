import { Suspense, type ReactNode } from "react";
import { BrowserOnly } from "@/components/atoms/browser-only";
import { AppShell } from "@/components/templates/app-shell";
import { ShellSkeleton } from "@/components/templates/shell-skeleton";

/**
 * Layout for every signed-in page. The server sends the skeleton straight away;
 * the browser then loads the demo data and draws the real shell and page.
 */
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <BrowserOnly>
        <AppShell>{children}</AppShell>
      </BrowserOnly>
    </Suspense>
  );
}
