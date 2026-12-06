import { ArrowRight } from "lucide-react";
import { CodeChip } from "@/components/atoms/code-chip";
import { InitialsAvatar } from "@/components/atoms/initials-avatar";

/** A role on the "Try the demo" page, drawn as a staff ID badge. Clicking it signs in. */
export function RoleCard({
  roleLabel,
  blurb,
  person,
  sites,
  onPick,
}: {
  roleLabel: string;
  blurb: string;
  person: { given: string; family: string; name: string; title: string };
  sites: string[];
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onPick}
      className="group relative flex h-full w-full flex-col rounded-xl bg-card p-5 pt-7 text-left ring-1 ring-foreground/10 transition hover:-translate-y-0.5 hover:shadow-md hover:ring-primary/50"
    >
      {/* The lanyard slot makes each card read as a staff ID badge */}
      <span aria-hidden className="absolute top-2.5 left-1/2 h-1.5 w-10 -translate-x-1/2 rounded-full bg-muted ring-1 ring-border" />
      <span className="flex items-center justify-between gap-2">
        <span className="text-base font-semibold text-foreground">{roleLabel}</span>
        <ArrowRight aria-hidden className="size-4 text-faint-foreground transition group-hover:translate-x-0.5 group-hover:text-primary" />
      </span>
      <span className="mt-1.5 flex-1 text-sm text-muted-foreground">{blurb}</span>
      <span className="mt-4 flex items-center gap-3 border-t border-dashed pt-3">
        <InitialsAvatar given={person.given} family={person.family} />
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-sm font-medium text-foreground">{person.name}</span>
          <span className="block truncate text-xs text-muted-foreground">{person.title}</span>
        </span>
        <span className="flex shrink-0 gap-1">
          {sites.map((s) => (
            <CodeChip key={s}>{s}</CodeChip>
          ))}
        </span>
      </span>
    </button>
  );
}
