import { ShieldCheck } from "lucide-react";
import { InitialsAvatar } from "@/components/atoms/initials-avatar";

/** Who is signed in: avatar, name, role and the 2FA flag. */
export function UserChip({ given, family, name, roleLabel, twoFactor }: { given: string; family: string; name: string; roleLabel: string; twoFactor: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <InitialsAvatar given={given} family={family} className="size-8" />
      <div className="leading-tight">
        <p className="text-sm font-medium whitespace-nowrap text-foreground">{name}</p>
        <p className="flex items-center gap-1 text-xs whitespace-nowrap text-muted-foreground">
          {roleLabel}
          {twoFactor && (
            <span className="inline-flex items-center gap-0.5 text-success" title="Two-factor sign-in is on">
              <ShieldCheck aria-hidden className="size-3" /> 2FA
            </span>
          )}
        </p>
      </div>
    </div>
  );
}
