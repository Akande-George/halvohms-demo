import Link from "next/link";

/** Group logo mark and name. */
export function Brand({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2.5 rounded-md">
      <span aria-hidden className="grid size-8 place-items-center rounded-md bg-brand font-display text-sm font-semibold text-white">
        AI
      </span>
      <span className="leading-tight">
        <span className="block text-sm font-semibold text-ink">Al-Iradat Health</span>
        <span className="block text-[11px] text-ink-faint">Hospital management system</span>
      </span>
    </Link>
  );
}
