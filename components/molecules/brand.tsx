import Link from "next/link";
import { BrandMark } from "@/components/atoms/brand-mark";
import { cn } from "@/lib/utils/cn";

/** Halvo HMS mark with a title and a small second line, linking home. */
export function Brand({ href = "/", title = "Halvo HMS", subtitle = "Hospital management", className }: { href?: string; title?: string; subtitle?: string; className?: string }) {
  return (
    <Link href={href} className={cn("flex min-w-0 items-center gap-2.5 rounded-lg", className)}>
      <BrandMark />
      <span className="min-w-0 leading-tight">
        <span className="block truncate text-sm font-semibold text-foreground">{title}</span>
        <span className="block truncate text-xs text-faint-foreground">{subtitle}</span>
      </span>
    </Link>
  );
}
