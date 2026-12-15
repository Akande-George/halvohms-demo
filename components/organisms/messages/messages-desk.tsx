"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { MessagesSquare, Plus } from "lucide-react";
import { getConversations } from "@/lib/data";
import { useData, useSession } from "@/lib/hooks/use-data";
import { can } from "@/lib/permissions";
import { cn } from "@/lib/utils/cn";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { PageHeader } from "@/components/molecules/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ChatList } from "./chat-list";
import { ChatThread } from "./chat-thread";
import { NewChatDialog } from "./new-chat-dialog";

/**
 * Staff chat. The chosen chat is in the address (?chat=...), so other pages can link
 * straight to it. On a phone the list and the thread take turns; from tablet up they sit side by side.
 */
export function MessagesDesk() {
  const { user, session } = useSession();
  const scope = session?.activeFacility ?? "all";
  const chatId = useSearchParams().get("chat");
  const [starting, setStarting] = useState(false);
  const { data: chats, error } = useData(() => getConversations(scope), [scope]);
  if (!user) return null;

  const active = chats?.find((c) => c.id === chatId);
  const canStart = can(user, "messages", "create");

  return (
    <>
      <PageHeader
        title="Messages"
        description="Chat with your department, the facility and your colleagues."
        actions={
          canStart ? (
            <Button onClick={() => setStarting(true)}>
              <Plus aria-hidden /> New chat
            </Button>
          ) : undefined
        }
      />
      {error && <ErrorState error={error} />}
      {!error && (
        <Card className="h-[70svh] min-h-96 flex-row gap-0 overflow-hidden p-0">
          <div className={cn("min-h-0 w-full overflow-y-auto md:block md:w-80 md:shrink-0 md:border-r", chatId ? "hidden" : "block")}>
            <ChatList chats={chats} activeId={chatId} />
          </div>
          <div className={cn("min-h-0 min-w-0 flex-1 md:block", chatId ? "block" : "hidden")}>
            {chatId ? (
              <ChatThread chat={active} chatId={chatId} />
            ) : (
              <EmptyState icon={MessagesSquare} title="Pick a chat">
                Choose a chat on the left, or start a new one.
              </EmptyState>
            )}
          </div>
        </Card>
      )}
      <NewChatDialog open={starting} onClose={() => setStarting(false)} />
    </>
  );
}
