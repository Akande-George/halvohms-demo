"use client";

import { Suspense } from "react";
import { usePathname } from "next/navigation";
import { BrowserOnly } from "@/components/atoms/browser-only";
import { Dialog, DialogTrigger } from "@/components/ui/dialog";
import { HalvoButton } from "./halvo-button";
import { HalvoPanel } from "./halvo-panel";
import { HalvoProvider, useHalvo } from "./halvo-provider";

/** The button and the chat, tied together as one dialog. */
function HalvoChat() {
  const { open, setOpen } = useHalvo();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <HalvoButton />
      </DialogTrigger>
      <HalvoPanel />
    </Dialog>
  );
}

/** Print pages (app/print) are for paper, so Halvo stays away from them. */
function HalvoOutsidePrint() {
  const pathname = usePathname();
  if (pathname.startsWith("/print")) return null;
  return <HalvoChat />;
}

/**
 * Halvo, the guide assistant, for every page. Mounted once in the root layout,
 * so the chat carries on while you move between pages. It reads who is signed
 * in from the demo data, which lives in the browser, hence <BrowserOnly>.
 */
export function Halvo() {
  return (
    <Suspense fallback={null}>
      <BrowserOnly>
        <HalvoProvider>
          <HalvoOutsidePrint />
        </HalvoProvider>
      </BrowserOnly>
    </Suspense>
  );
}
