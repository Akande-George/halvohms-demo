import { ChevronRight } from "lucide-react";
import { CodeChip } from "@/components/atoms/code-chip";
import { InitialsAvatar } from "@/components/atoms/initials-avatar";

/** One role on the "Where to?" start page: who you will be, what you can try, and where they work. */
export function RoleRow({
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
      className="group flex w-full items-center gap-3.5 rounded-xl border bg-card px-4 py-3.5 text-left shadow-soft transition hover:border-primary/40 hover:shadow-md focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <InitialsAvatar given={person.given} family={person.family} className="size-10" />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-[15px] font-semibold text-foreground">{roleLabel}</span>
          <span className="truncate text-xs text-muted-foreground">
            {person.name}, {person.title}
          </span>
        </span>
        <span className="mt-0.5 block text-sm text-muted-foreground">{blurb}</span>
      </span>
      <span className="hidden shrink-0 gap-1 sm:flex">
        {sites.map((s) => (
          <CodeChip key={s}>{s}</CodeChip>
        ))}
      </span>
      <ChevronRight aria-hidden className="size-4 shrink-0 text-faint-foreground transition group-hover:translate-x-0.5 group-hover:text-primary" />
    </button>
  );
}
