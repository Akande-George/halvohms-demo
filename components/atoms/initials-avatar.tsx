import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { cn } from "@/lib/utils/cn";

// Soft colours for avatars; each person always gets the same one
const PALETTE = [
  "bg-accent text-accent-foreground",
  "bg-success-tint text-success-foreground",
  "bg-warning-tint text-warning-foreground",
  "bg-info-tint text-info-foreground",
  "bg-violet-tint text-violet-foreground",
  "bg-destructive-tint text-destructive-foreground",
];

function colourFor(text: string): string {
  let hash = 0;
  for (const char of text) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return PALETTE[hash % PALETTE.length];
}

/** Round avatar with a person's initials (the demo has no photos). */
export function InitialsAvatar({ given, family, className }: { given: string; family: string; className?: string }) {
  return (
    <Avatar aria-hidden className={cn("size-9", className)}>
      <AvatarFallback className={cn("text-xs font-semibold", colourFor(given + family))}>{`${given[0] ?? ""}${family[0] ?? ""}`.toUpperCase()}</AvatarFallback>
    </Avatar>
  );
}
