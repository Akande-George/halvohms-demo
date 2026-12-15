"use client";

import { ArrowRight, BookOpen, Users } from "lucide-react";
import { canUseTopic } from "@/lib/help/access";
import { findTopic, type HalvoReply as Reply } from "@/lib/help/assistant";
import type { HelpTopic } from "@/lib/help/types";
import { Button } from "@/components/ui/button";
import { ChatLink, guideHref, SuggestedQuestions, TopicChips } from "./halvo-links";
import { useHalvo } from "./halvo-provider";

/** The "Open this page" button, or what to do instead when it cannot be used. */
function OpenAction({ topic }: { topic: HelpTopic }) {
  const { user } = useHalvo();
  // Topics about the guide itself (or the demo banner) have no page of their own
  if (topic.href === "/help") return null;
  if (!user) {
    return (
      <Button asChild size="sm">
        <ChatLink href="/">
          Pick a role to try this <ArrowRight aria-hidden />
        </ChatLink>
      </Button>
    );
  }
  if (canUseTopic(user, topic)) {
    return (
      <Button asChild size="sm">
        <ChatLink href={topic.href}>
          Open this page <ArrowRight aria-hidden />
        </ChatLink>
      </Button>
    );
  }
  const who = topic.tryAs.join("; ");
  return <p className="w-full text-xs text-muted-foreground">{who ? `Your role can't use this. Try it as ${who}.` : "Your role can't use this. Switch to a role that can."}</p>;
}

/** A guide topic as Halvo's answer: title, summary, numbered steps, who to try it as, and links. */
function TopicAnswer({ topic, relatedIds }: { topic: HelpTopic; relatedIds: string[] }) {
  const { user } = useHalvo();
  return (
    <div>
      <p className="font-semibold">{topic.title}</p>
      <p className="mt-1 text-muted-foreground">{topic.summary}</p>
      <ol className="mt-2 list-decimal space-y-1.5 pl-5 marker:font-medium marker:text-muted-foreground">
        {topic.steps.map((step) => (
          <li key={step} className="pl-0.5 break-words">
            {step}
          </li>
        ))}
      </ol>
      {topic.tryAs.length > 0 && (
        <p className="mt-2 flex items-start gap-1.5 text-xs text-muted-foreground">
          <Users aria-hidden className="mt-0.5 size-3.5 shrink-0 text-primary" />
          <span>
            <span className="font-medium text-foreground">Try it as: </span>
            {topic.tryAs.join("; ")}
          </span>
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <OpenAction topic={topic} />
        <Button asChild size="sm" variant="outline">
          <ChatLink href={guideHref(!!user, topic.id)}>
            <BookOpen aria-hidden /> Read in the guide
          </ChatLink>
        </Button>
      </div>
      <TopicChips label="Related:" groupName="Related topics" ids={relatedIds} />
    </div>
  );
}

const SMALL_TALK_TEXT = {
  greeting: "Hello! Ask me how to do anything in the demo. For example:",
  thanks: "You're welcome. Ask me anything else about the demo whenever you like.",
  about: "I'm Halvo, the guide to this demo. I answer from the How to use guide: the steps for a job, who to try it as, and a link to the page. I can't see patients or other demo data. Try one of these:",
  help: "Tell me what you want to do, in your own words. For example:",
} as const;

/** Halvo's side of the chat, worked out from the reply object. */
export function HalvoReply({ reply }: { reply: Reply }) {
  const { user } = useHalvo();
  if (reply.kind === "smalltalk") {
    return (
      <div>
        <p>{SMALL_TALK_TEXT[reply.talk]}</p>
        {reply.talk !== "thanks" && <SuggestedQuestions className="mt-2" />}
      </div>
    );
  }
  if (reply.kind === "topic") {
    const topic = findTopic(reply.topicId);
    if (topic) return <TopicAnswer topic={topic} relatedIds={reply.relatedIds} />;
  }
  const nearIds = reply.kind === "none" ? reply.nearIds : [];
  return (
    <div>
      <p>I couldn&apos;t find that in the guide. Try other words, such as the name of a button or a page.</p>
      <TopicChips label="These might help:" groupName="Topics that might help" ids={nearIds} />
      <ChatLink href={guideHref(!!user)} className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary underline-offset-2 hover:underline">
        <BookOpen aria-hidden className="size-3.5" /> Browse the full guide
      </ChatLink>
    </div>
  );
}
