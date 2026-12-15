"use client";

import { createContext, use, useEffect, useRef, useState, type ReactNode } from "react";
import { getDemoDataCreatedAt } from "@/lib/data";
import { answerQuestion, answerTopic, findTopic, type HalvoReply } from "@/lib/help/assistant";
import { useData, useSession } from "@/lib/hooks/use-data";
import type { Practitioner } from "@/lib/types";

/** One line in the chat: something the person asked, or Halvo's answer. */
export type ChatLine = { id: number; from: "you"; text: string } | { id: number; from: "halvo"; reply: HalvoReply };

interface HalvoState {
  open: boolean;
  setOpen: (open: boolean) => void;
  lines: ChatLine[];
  /** True for a moment after a question, while "Halvo is typing" shows */
  typing: boolean;
  /** The signed-in person, or null before sign-in */
  user: Practitioner | null;
  ask: (question: string) => void;
  /** Show one topic as Halvo's answer (a "Related" chip or a near miss) */
  showTopic: (topicId: string) => void;
  startOver: () => void;
  /** Close Halvo because a link in the chat is taking the person to another page */
  closeForLink: () => void;
  /** True (once) when Halvo just closed for a link: focus then goes to the new page, not back to the button */
  takeLeavingByLink: () => boolean;
}

const HalvoContext = createContext<HalvoState | null>(null);

export function useHalvo(): HalvoState {
  const state = use(HalvoContext);
  if (!state) throw new Error("useHalvo must be used inside <HalvoProvider>");
  return state;
}

/** How long "Halvo is typing" shows. None for people who asked their device for less motion. */
function typingDelay(): number {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 400;
}

/**
 * Holds Halvo's conversation. It sits in the root layout, so it survives moving
 * between pages. It lives in memory only (nothing saved), and is cleared when
 * the person signs out or switches person, or the demo data is reset.
 */
export function HalvoProvider({ children }: { children: ReactNode }) {
  const { user } = useSession();
  // Changes whenever the demo data is reset or rebuilt for a new hospital name
  const { data: seededAt = null } = useData(() => getDemoDataCreatedAt());
  const [open, setOpen] = useState(false);
  const [lines, setLines] = useState<ChatLine[]>([]);
  const [typing, setTyping] = useState(false);
  const nextId = useRef(1);
  const timer = useRef<number | undefined>(undefined);
  const leavingByLink = useRef(false);

  // Clear the chat after a reset, a sign-out or a switch to another person.
  // (Signing in from the start page keeps it: the visitor may have asked first.)
  // This compares with the last values seen, during render, which React allows for "reset state when X changes".
  const userId = user?.id ?? null;
  const [seen, setSeen] = useState({ seededAt, userId });
  const [clears, setClears] = useState(0);
  if (seen.seededAt !== seededAt || seen.userId !== userId) {
    setSeen({ seededAt, userId });
    if (seen.seededAt !== seededAt || seen.userId !== null) {
      setLines([]);
      setTyping(false);
      setClears((n) => n + 1);
    }
  }

  // Never let a pending reply land after the chat was cleared, or after Halvo is removed
  useEffect(() => () => window.clearTimeout(timer.current), [clears]);

  function add(line: { from: "you"; text: string } | { from: "halvo"; reply: HalvoReply }) {
    const id = nextId.current++;
    setLines((all) => [...all, { ...line, id }]);
  }

  /** Show the person's words at once, then Halvo's reply after the typing pause. */
  function exchange(text: string, reply: HalvoReply) {
    add({ from: "you", text });
    window.clearTimeout(timer.current);
    const delay = typingDelay();
    if (delay === 0) {
      add({ from: "halvo", reply });
      return;
    }
    setTyping(true);
    timer.current = window.setTimeout(() => {
      setTyping(false);
      add({ from: "halvo", reply });
    }, delay);
  }

  const state: HalvoState = {
    open,
    setOpen,
    lines,
    typing,
    user,
    ask(question) {
      const text = question.trim();
      if (text) exchange(text, answerQuestion(text, user));
    },
    showTopic(topicId) {
      const topic = findTopic(topicId);
      if (topic) exchange(topic.title, answerTopic(topicId, user));
    },
    startOver() {
      window.clearTimeout(timer.current);
      setTyping(false);
      setLines([]);
    },
    closeForLink() {
      leavingByLink.current = true;
      setOpen(false);
    },
    takeLeavingByLink() {
      const leaving = leavingByLink.current;
      leavingByLink.current = false;
      return leaving;
    },
  };

  return <HalvoContext value={state}>{children}</HalvoContext>;
}
