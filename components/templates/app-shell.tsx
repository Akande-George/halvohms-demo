"use client";

import { ConfirmProvider } from "@/components/molecules/confirm-provider";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { DoorOpen } from "lucide-react";
import { trackDemoVisit } from "@/lib/data";
import { useSession } from "@/lib/hooks/use-data";
import { EmptyState } from "@/components/molecules/empty-state";
import { UrgentBar } from "@/components/organisms/announcements/urgent-bar";
import { CommandPalette } from "@/components/organisms/command-palette";
import { ResetDialog } from "@/components/organisms/reset-dialog";
import { Sidebar } from "@/components/organisms/sidebar";
import { TopBar } from "@/components/organisms/top-bar";
import { Button } from "@/components/ui/button";

/**
 * Frame around every signed-in page: sidebar, top bar, search palette and
 * the reset dialog. Asks you to pick a role if nobody is signed in.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const { session, user } = useSession();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  // A returning visitor may open a saved link straight into the app: count the visit (once a day)
  useEffect(() => trackDemoVisit(), []);

  if (!session || !user) {
    return (
      <main className="flex flex-1 items-center justify-center p-6">
        <div className="text-center">
          <EmptyState icon={DoorOpen} title="Choose a role to start">
            The demo needs to know who you are pretending to be.
          </EmptyState>
          <Button asChild>
            <Link href="/">Try the demo</Link>
          </Button>
        </div>
      </main>
    );
  }

  const openReset = () => setResetOpen(true);
  return (
    <ConfirmProvider>
    <div className="flex min-h-0 flex-1">
      <Sidebar user={user} scope={session.activeFacility} open={menuOpen} onOpenChange={setMenuOpen} onReset={openReset} />
      <div className="flex min-w-0 flex-1 flex-col overflow-y-auto">
        <UrgentBar />
        <TopBar user={user} session={session} onMenu={() => setMenuOpen(true)} onSearch={() => setSearchOpen(true)} onReset={openReset} />
        <main id="main" className="mx-auto w-full max-w-[1400px] flex-1 px-4 pt-4 pb-24 md:px-8">
          {children}
        </main>
      </div>
      <CommandPalette who={user} open={searchOpen} onOpenChange={setSearchOpen} onReset={openReset} />
      <ResetDialog open={resetOpen} onOpenChange={setResetOpen} />
    </div>
    </ConfirmProvider>
  );
}
