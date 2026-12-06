import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { cn } from "@/lib/utils/cn";

/** Round avatar with a person's initials (the demo has no photos). */
export function InitialsAvatar({ given, family, className }: { given: string; family: string; className?: string }) {
  return (
    <Avatar aria-hidden className={cn("size-9", className)}>
      <AvatarFallback className="bg-accent text-xs font-semibold text-accent-foreground">
        {`${given[0] ?? ""}${family[0] ?? ""}`.toUpperCase()}
      </AvatarFallback>
    </Avatar>
  );
}
