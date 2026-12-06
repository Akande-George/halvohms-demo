import Link from "next/link";
import { BrandMark } from "@/components/atoms/brand-mark";

/** Logo mark plus the group name, linking home. */
export function Brand({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2.5 rounded-md">
      <BrandMark />
      <span className="leading-tight">
        <span className="block text-sm font-semibold text-foreground">Al-Iradat Health</span>
        <span className="block text-[11px] text-faint-foreground">Hospital management system</span>
      </span>
    </Link>
  );
}
