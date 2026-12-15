import { cn } from "@/lib/utils/cn";

/**
 * The Halvo HMS logo: six coloured bars that form an "H".
 * Same drawing as public/logo.svg, written inline so it shows instantly.
 * The logo is tall and thin, so it sits centred in a square box.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("grid size-8 shrink-0 place-items-center", className)}>
      <svg viewBox="0 0 600 1271" className="h-full w-auto" fill="none">
        <rect x="217" width="166" height="1271" fill="#4A45A8" />
        <rect x="434" y="622" width="166" height="649" fill="#36B7A5" />
        <rect y="339" width="166" height="601" fill="#8EDBD0" />
        <rect y="1" width="166" height="305" fill="#EAF0FF" />
        <rect y="973" width="166" height="298" fill="#26334A" />
        <rect x="434" y="1" width="166" height="587" fill="#6C83D5" />
      </svg>
    </span>
  );
}
