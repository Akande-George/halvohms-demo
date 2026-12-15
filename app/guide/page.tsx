"use client";

import Link from "next/link";
import { Suspense, useEffect } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { BrowserOnly } from "@/components/atoms/browser-only";
import { BrandMark } from "@/components/atoms/brand-mark";
import { HelpDesk } from "@/components/organisms/help/help-desk";
import { useSession } from "@/lib/hooks/use-data";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * "How to use" before anyone has signed in. The demo banner comes from the root layout.
 * Someone who is already signed in is sent to /help instead, because /help is inside the
 * app and can also filter topics by role. The topics themselves are shared (HelpDesk).
 */
function GuideBody() {
  const { user } = useSession();
  const router = useRouter();
  useEffect(() => {
    if (user) router.replace(`/help${window.location.hash}`);
  }, [user, router]);
  if (user) return <Skeleton className="h-96 rounded-2xl" aria-busy="true" aria-label="Opening the guide" />;
  return <HelpDesk publicView />;
}

export default function GuidePage() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b bg-card px-4 py-3 md:px-8">
        <Link href="/" className="flex items-center gap-2 rounded-lg">
          <BrandMark className="size-8" />
          <span className="text-lg font-bold tracking-tight text-foreground">Halvo HMS</span>
        </Link>
        <Link href="/" className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-medium text-primary hover:bg-muted">
          <ArrowLeft aria-hidden className="size-4" /> Back to start
        </Link>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-8 pb-24 md:px-8">
        <Suspense fallback={<Skeleton className="h-96 rounded-2xl" aria-busy="true" aria-label="Loading the guide" />}>
          <BrowserOnly>
            <GuideBody />
          </BrowserOnly>
        </Suspense>
      </main>
    </div>
  );
}
