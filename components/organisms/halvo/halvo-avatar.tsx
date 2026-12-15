import { BrandMark } from "@/components/atoms/brand-mark";

/** Halvo's round picture beside its messages: the Halvo HMS logo. Decoration only. */
export function HalvoAvatar() {
  return (
    <span aria-hidden data-testid="halvo-avatar" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-card ring-1 ring-border">
      <BrandMark className="size-5" />
    </span>
  );
}
