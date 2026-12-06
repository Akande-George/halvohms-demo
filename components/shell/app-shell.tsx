"use client";

import { useState, type ReactNode } from "react";
import { DoorOpen } from "lucide-react";
import { useSession } from "@/lib/hooks/use-data";
import { ButtonLink } from "@/components/ui/button";
import { Sidebar } from "./sidebar";
import { TopBar } from "./top-bar";

/** Sidebar + top bar around every signed-in page. Asks you to pick a role if nobody is signed in. */
export function AppShell({ children }: { children: ReactNode }) {
  const { session, user } = useSession();
  const [menuOpen, setMenuOpen] = useState(false);

  if (!session || !user) {
    return (
      <main className="flex flex-1 items-center justify-center p-6">
        <div className="max-w-sm text-center">
          <DoorOpen aria-hidden className="mx-auto size-10 text-ink-faint" strokeWidth={1.5} />
          <h1 className="mt-3 text-lg font-semibold">Choose a role to start</h1>
          <p className="mt-1 text-sm text-ink-soft">The demo needs to know who you are pretending to be.</p>
          <ButtonLink href="/" className="mt-5">
            Try the demo
          </ButtonLink>
        </div>
      </main>
    );
  }

  return (
    <div className="flex flex-1">
      <Sidebar role={user.role} open={menuOpen} onClose={() => setMenuOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar user={user} session={session} onMenu={() => setMenuOpen(true)} />
        <main id="main" className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 md:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
