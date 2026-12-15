"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { ArrowLeft, MessagesSquare } from "lucide-react";
import { getMessages, markConversationRead, type ChatSummary } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Composer } from "./composer";
import { MessageBubble } from "./message-bubble";

/** The right column: the chosen chat, newest message at the bottom. */
export function ChatThread({ chat, chatId }: { chat: ChatSummary | undefined; chatId: string }) {
  const { data: messages, error } = useData(() => getMessages(chatId), [chatId]);
  const scroller = useRef<HTMLDivElement>(null);
  const unread = chat?.unread ?? 0;
  const count = messages?.length ?? 0;

  // Mark as read when opened and whenever new messages arrive while it is open
  useEffect(() => {
    if (!messages || unread === 0) return;
    try {
      markConversationRead(chatId);
    } catch {
      // The thread already shows the error
    }
  }, [chatId, unread, messages]);

  // Keep the newest message in view. Scroll the thread itself, so the whole page does not jump on phones.
  useEffect(() => {
    const box = scroller.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [chatId, count]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-2 border-b px-3 py-2.5">
        <Link href="/messages" className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-sm font-medium text-primary hover:bg-muted md:hidden">
          <ArrowLeft aria-hidden className="size-4" /> Back to chats
        </Link>
        <div className="min-w-0">
          <h2 className="truncate text-sm font-semibold">{chat?.title ?? "Chat"}</h2>
          {chat && (
            <p className="truncate text-xs text-muted-foreground">
              {chat.subtitle}
              {chat.kind !== "direct" ? `, ${chat.memberCount} people` : ""}
            </p>
          )}
        </div>
      </div>

      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto p-3">
        {error && <ErrorState error={error} />}
        {!messages && !error && (
          <div aria-busy="true" className="space-y-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-12 w-2/3" />
            ))}
          </div>
        )}
        {messages && messages.length === 0 && (
          <EmptyState icon={MessagesSquare} title="No messages yet. Say hello." />
        )}
        {messages && messages.length > 0 && (
          <ul>
            {messages.map((m, i) => (
              <MessageBubble key={m.id} message={m} previous={messages[i - 1]} />
            ))}
          </ul>
        )}
      </div>

      {!error && <Composer chatId={chatId} />}
    </div>
  );
}
