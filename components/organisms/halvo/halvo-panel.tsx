"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { RotateCcw, Send, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogClose, DialogDescription, DialogOverlay, DialogPortal, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils/cn";
import { HalvoAvatar } from "./halvo-avatar";
import { SuggestedQuestions } from "./halvo-links";
import { useHalvo } from "./halvo-provider";
import { HalvoReply } from "./halvo-reply";

/** One chat row: Halvo on the left with its avatar, the person on the right (like staff chat). */
function Bubble({ from, line, children }: { from: "you" | "halvo"; line?: number; children: ReactNode }) {
  const mine = from === "you";
  return (
    <li data-line={line} className={cn("flex gap-2", mine ? "justify-end" : "justify-start")}>
      {!mine && <HalvoAvatar />}
      <div className={cn("min-w-0 rounded-2xl px-3.5 py-2 text-sm break-words", mine ? "max-w-[85%] bg-primary text-primary-foreground" : "max-w-[90%] bg-muted text-foreground")}>
        {/* Screen readers hear who is speaking; the look already shows it */}
        <span className="sr-only">{mine ? "You said: " : "Halvo said: "}</span>
        {children}
      </div>
    </li>
  );
}

/** Put keyboard focus on the page's main area, so a keyboard or screen reader user starts on the new page. */
function focusMain(): boolean {
  const main = document.querySelector<HTMLElement>("#main") ?? document.querySelector<HTMLElement>("main");
  if (!main) return false;
  if (!main.hasAttribute("tabindex")) main.tabIndex = -1;
  main.focus({ preventScroll: true });
  return true;
}

/**
 * The chat window. A dialog, so Esc closes it, focus stays inside while it is
 * open and goes back to the "Ask Halvo" button after. Full screen on phones,
 * a 380 by 560 panel in the corner on tablets and computers.
 */
export function HalvoPanel() {
  const { lines, typing, ask, startOver, takeLeavingByLink } = useHalvo();
  const [text, setText] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLLIElement>(null);
  const logRef = useRef<HTMLOListElement>(null);

  // Keep the newest message in view. A long answer from Halvo is shown from its first line.
  useEffect(() => {
    const last = lines.at(-1);
    if (!typing && last?.from === "halvo") logRef.current?.querySelector(`[data-line="${last.id}"]`)?.scrollIntoView({ block: "start" });
    else endRef.current?.scrollIntoView({ block: "end" });
  }, [lines, typing]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!text.trim()) return;
    ask(text);
    setText("");
  }

  return (
    <DialogPortal>
      <DialogOverlay className="bg-black/10 supports-backdrop-filter:backdrop-blur-none" />
      <DialogPrimitive.Content
        className={cn(
          // Phones: the whole screen. dvh follows the browser's address bar as it shows and hides.
          "fixed inset-x-0 top-0 z-50 flex h-dvh flex-col bg-popover text-popover-foreground outline-none",
          "sm:inset-auto sm:right-4 sm:bottom-4 sm:h-[min(560px,calc(100dvh-2rem))] sm:w-[380px] sm:overflow-hidden sm:rounded-2xl sm:shadow-2xl sm:ring-1 sm:ring-foreground/10",
          "data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0 motion-reduce:animate-none",
        )}
        // Start in the question box rather than on the first header button
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          inputRef.current?.focus();
        }}
        // Closed by Esc or the close button: focus goes back to "Ask Halvo" (the default).
        // Closed by a link to another page: focus goes to that page's main area instead.
        onCloseAutoFocus={(event) => {
          if (!takeLeavingByLink()) return;
          event.preventDefault();
          focusMain();
          // The new page may still be loading: try again once it has drawn
          window.setTimeout(() => {
            if (document.activeElement === document.body || document.activeElement?.closest("[data-halvo-button]")) focusMain();
          }, 400);
        }}
      >
        <header className="flex items-center gap-2.5 border-b px-4 py-3">
          <HalvoAvatar size={40} blink />
          <div className="min-w-0 flex-1">
            <DialogTitle className="text-base font-semibold">Halvo</DialogTitle>
            <DialogDescription className="text-xs">Your guide to the demo</DialogDescription>
          </div>
          <Button variant="ghost" size="sm" onClick={startOver} disabled={lines.length === 0}>
            <RotateCcw aria-hidden /> Start over
          </Button>
          <DialogClose asChild>
            <Button variant="ghost" size="icon" aria-label="Close">
              <XIcon aria-hidden />
            </Button>
          </DialogClose>
        </header>

        <ol ref={logRef} role="log" aria-live="polite" aria-label="Conversation with Halvo" className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-4">
          <Bubble from="halvo">
            <p>Hi, I&apos;m Halvo. Ask me how to do anything in the demo.</p>
            <SuggestedQuestions className="mt-2" />
          </Bubble>
          {lines.map((line) =>
            line.from === "you" ? (
              <Bubble key={line.id} line={line.id} from="you">
                <p className="whitespace-pre-wrap">{line.text}</p>
              </Bubble>
            ) : (
              <Bubble key={line.id} line={line.id} from="halvo">
                <HalvoReply reply={line.reply} />
              </Bubble>
            ),
          )}
          {typing && (
            <li className="flex items-center gap-2 text-xs text-muted-foreground">
              <HalvoAvatar size={28} />
              <span>Halvo is typing</span>
              <span aria-hidden className="flex gap-0.5">
                {[0, 150, 300].map((delay) => (
                  <span key={delay} className="size-1.5 rounded-full bg-muted-foreground/60 motion-safe:animate-bounce" style={{ animationDelay: `${delay}ms` }} />
                ))}
              </span>
            </li>
          )}
          <li ref={endRef} aria-hidden className="h-0" />
        </ol>

        <form onSubmit={submit} className="flex items-center gap-2 border-t p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <label htmlFor="halvo-question" className="sr-only">
            Ask Halvo a question
          </label>
          <Input
            ref={inputRef}
            id="halvo-question"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Ask how to do something"
            autoComplete="off"
            maxLength={200}
          />
          <Button type="submit" disabled={!text.trim()}>
            <Send aria-hidden /> Send
          </Button>
        </form>
      </DialogPrimitive.Content>
    </DialogPortal>
  );
}
