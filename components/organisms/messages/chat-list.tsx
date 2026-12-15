"use client";

import Link from "next/link";
import { MessagesSquare, User, Users } from "lucide-react";
import type { ChatSummary } from "@/lib/data";
import { formatTime } from "@/lib/utils/time";
import { cn } from "@/lib/utils/cn";
import { CountBadge } from "@/components/atoms/count-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { Skeleton } from "@/components/ui/skeleton";

/** The left column: every chat I belong to, groups first. */
export function ChatList({ chats, activeId }: { chats: ChatSummary[] | undefined; activeId: string | null }) {
  if (!chats) {
    return (
      <div aria-busy="true" className="space-y-2 p-3">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-14" />
        ))}
      </div>
    );
  }
  if (chats.length === 0) {
    return (
      <EmptyState icon={MessagesSquare} title="No chats yet">
        Use New chat to message a colleague.
      </EmptyState>
    );
  }
  return (
    <ul className="divide-y">
      {chats.map((chat) => {
        const Icon = chat.kind === "direct" ? User : Users;
        return (
          <li key={chat.id}>
            <Link
              href={`/messages?chat=${encodeURIComponent(chat.id)}`}
              aria-current={chat.id === activeId ? "page" : undefined}
              className={cn("flex items-center gap-3 px-3 py-3 outline-none hover:bg-muted focus-visible:bg-muted", chat.id === activeId && "bg-accent")}
            >
              <Icon aria-hidden className="size-5 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className={cn("truncate text-sm", chat.unread > 0 ? "font-semibold" : "font-medium")}>{chat.title}</span>
                  {chat.lastMessage && <span className="shrink-0 text-xs text-muted-foreground">{formatTime(chat.lastMessage.sent)}</span>}
                </span>
                <span className="block truncate text-xs text-muted-foreground">{chat.lastMessage?.text ?? chat.subtitle}</span>
              </span>
              <CountBadge count={chat.unread} />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
