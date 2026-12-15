import { cn } from "@/lib/utils/cn";
import { initialsOf, senderColour } from "./sender-colour";

/** A round badge with the sender's initials. The name is read out in the line above the bubble, so this is decoration. */
export function SenderAvatar({ id, name }: { id: string; name: string }) {
  return (
    <span
      aria-hidden
      data-testid="sender-avatar"
      className={cn("flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white", senderColour(id).avatar)}
    >
      {initialsOf(name)}
    </span>
  );
}
