"use client";

import Link from "next/link";
import { ArrowRight, ChevronDown, Link2, Users } from "lucide-react";
import type { HelpTopic } from "@/lib/help/types";
import { cn } from "@/lib/utils/cn";
import { Button } from "@/components/ui/button";

/**
 * One guide topic as an expandable section. The id is the page anchor, so
 * /help#record-vital-signs opens this topic. `canOpen` is false when the
 * signed-in role cannot use the page the topic describes.
 */
export function HelpTopicCard({ topic, open, canOpen, signedOut = false, onToggle }: { topic: HelpTopic; open: boolean; canOpen: boolean; signedOut?: boolean; onToggle: () => void }) {
  const panelId = `${topic.id}-panel`;
  const showLink = topic.href !== "/help";
  return (
    <section id={topic.id} className="scroll-mt-24 rounded-xl border bg-card shadow-soft">
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={onToggle}
          className="flex w-full items-start gap-3 rounded-xl px-4 py-3.5 text-left outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-foreground">{topic.title}</span>
            <span className="mt-0.5 block text-sm text-muted-foreground">{topic.summary}</span>
            <span className="mt-1 block text-xs font-medium text-faint-foreground">{topic.module}</span>
          </span>
          <ChevronDown aria-hidden className={cn("mt-1 size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
        </button>
      </h3>
      {open && (
        <div id={panelId} className="space-y-5 border-t px-4 py-4">
          {topic.tryAs.length > 0 && (
            <p className="flex items-start gap-2 text-sm text-muted-foreground">
              <Users aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
              <span>
                <span className="font-medium text-foreground">Try it as: </span>
                {topic.tryAs.join("; ")}
              </span>
            </p>
          )}
          <div>
            <h4 className="mb-2 text-sm font-semibold text-foreground">Steps</h4>
            <ol className="list-decimal space-y-2 pl-5 text-sm text-foreground marker:font-medium marker:text-muted-foreground">
              {topic.steps.map((step) => (
                <li key={step} className="pl-1 break-words">
                  {step}
                </li>
              ))}
            </ol>
          </div>
          {topic.goodToKnow.length > 0 && (
            <div className="rounded-lg border border-info/25 bg-info-tint p-3">
              <h4 className="mb-1.5 text-sm font-semibold text-info-foreground">Good to know</h4>
              <ul className="list-disc space-y-1.5 pl-5 text-sm text-info-foreground">
                {topic.goodToKnow.map((line) => (
                  <li key={line} className="break-words">
                    {line}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3">
            {showLink &&
              (signedOut ? (
                <Button asChild size="sm">
                  <Link href="/">
                    Pick a role to try this <ArrowRight aria-hidden />
                  </Link>
                </Button>
              ) : canOpen ? (
                <Button asChild size="sm">
                  <Link href={topic.href}>
                    Open this page <ArrowRight aria-hidden />
                  </Link>
                </Button>
              ) : (
                <span className="text-sm text-muted-foreground">Your current role cannot open this page. Switch to one of the people above to try it.</span>
              ))}
            <a href={`#${topic.id}`} className="inline-flex items-center gap-1 text-xs text-muted-foreground underline-offset-2 hover:underline">
              <Link2 aria-hidden className="size-3.5" /> Link to this topic
            </a>
          </div>
        </div>
      )}
    </section>
  );
}
