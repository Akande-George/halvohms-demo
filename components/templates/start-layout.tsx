import Link from "next/link";
import { CircleHelp } from "lucide-react";
import type { ReactNode } from "react";
import { BrandMark } from "@/components/atoms/brand-mark";

/** Centred, quiet layout for the start pages ("Which hospital?" and "Where to?"). */
export function StartLayout({ children }: { children: ReactNode }) {
  return (
    <div className="dot-grid flex flex-1 flex-col">
      {/* Three columns: empty, the brand in the middle, "How to use" on the right. Columns never overlap,
          so on a narrow phone the brand moves a little left instead of running into the link. */}
      <header className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 pt-10 md:px-8">
        <span aria-hidden />
        <Link href="/" data-testid="start-brand" className="flex items-center gap-2 rounded-lg">
          <BrandMark className="size-9" />
          <span className="text-xl font-bold tracking-tight text-foreground">Halvo HMS</span>
        </Link>
        {/* Always visible, even on a brand-new browser, so the guide can be read before picking a role */}
        <Link href="/guide" className="inline-flex items-center gap-1.5 justify-self-end rounded-lg px-2 py-1.5 text-sm font-medium whitespace-nowrap text-primary hover:bg-muted">
          <CircleHelp aria-hidden className="size-4" /> How to use
        </Link>
      </header>
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-12 md:py-16">{children}</main>
      <footer className="flex flex-wrap justify-center gap-x-5 gap-y-1 px-4 pb-24 text-xs text-muted-foreground">
        <span>Halvo HMS, hospital management system</span>
        <span>Demo with made-up patients and staff</span>
        <span>Data stays in this browser</span>
      </footer>
    </div>
  );
}
