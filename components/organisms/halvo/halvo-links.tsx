"use client";

import Link from "next/link";
import type { ComponentProps } from "react";
import { usePathname } from "next/navigation";
import { findTopic, suggestionsFor } from "@/lib/help/assistant";
import { cn } from "@/lib/utils/cn";
import { useHalvo } from "./halvo-provider";

/** The guide page to link to: /help when signed in, the public /guide before. */
export function guideHref(signedIn: boolean, topicId?: string): string {
  return `${signedIn ? "/help" : "/guide"}${topicId ? `#${topicId}` : ""}`;
}

/**
 * A link inside the chat. It closes Halvo (the chat is kept) and moves to the page.
 * The guide listens for "hashchange" to open a topic, which a link on the same page
 * does not fire, so we send one ourselves.
 */
export function ChatLink({ href, onClick, ...rest }: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  const { closeForLink } = useHalvo();
  const pathname = usePathname();
  return (
    <Link
      {...rest}
      href={href}
      onClick={(event) => {
        onClick?.(event);
        closeForLink();
        if (href.split("#")[0] === pathname) window.setTimeout(() => window.dispatchEvent(new HashChangeEvent("hashchange")), 0);
      }}
    />
  );
}

const chip = "rounded-full border bg-card px-3 py-1.5 text-left text-xs font-medium text-primary hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** Tappable topic titles ("Related" and near misses). Tapping one shows that topic. */
export function TopicChips({ label, groupName, ids }: { label: string; groupName: string; ids: string[] }) {
  const { showTopic } = useHalvo();
  const topics = ids.map(findTopic).filter((t) => !!t);
  if (topics.length === 0) return null;
  return (
    <div role="group" aria-label={groupName} className="mt-3">
      <p aria-hidden className="mb-1.5 text-xs font-semibold text-muted-foreground">{label}</p>
      <div className="flex flex-wrap gap-1.5">
        {topics.map((t) => (
          <button key={t.id} type="button" className={chip} onClick={() => showTopic(t.id)}>
            {t.title}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Suggested questions as buttons: fitted to the role when signed in. Pressing one asks it. */
export function SuggestedQuestions({ className }: { className?: string }) {
  const { ask, user } = useHalvo();
  return (
    <div className={cn("flex flex-wrap gap-1.5", className)}>
      {suggestionsFor(user).map((s) => (
        <button key={s.question} type="button" className={chip} onClick={() => ask(s.question)}>
          {s.question}
        </button>
      ))}
    </div>
  );
}
