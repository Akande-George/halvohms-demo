"use client";

import { useState, type FormEvent } from "react";
import { ClipboardList, Send } from "lucide-react";
import { canPostHandover, messageSchema, sendMessage } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import { HandoverDialog } from "./handover-dialog";

/** The box at the bottom of a thread. Enter sends, Shift+Enter starts a new line. Supports bold, italic and lists. */
export function Composer({ chatId }: { chatId: string }) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [handoverOpen, setHandoverOpen] = useState(false);
  // Only department groups take handovers
  const { data: canHandover } = useData(() => canPostHandover(chatId), [chatId]);

  function send(event?: FormEvent) {
    event?.preventDefault();
    const parsed = messageSchema.safeParse({ text });
    if (!parsed.success) return setError(parsed.error.issues[0].message);
    try {
      sendMessage(chatId, parsed.data);
      setText("");
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <form onSubmit={send} className="border-t p-3">
      <Label htmlFor="message-text" className="sr-only">
        Message
      </Label>
      <div className="flex items-end gap-2">
        <RichTextEditor
          id="message-text"
          value={text}
          onValueChange={(v) => setText(v)}
          onEnter={() => send()}
          placeholder="Write a message"
          rows={1}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "message-error" : undefined}
          className="max-h-48 overflow-y-auto"
        />
        {canHandover && (
          <Button type="button" variant="outline" onClick={() => setHandoverOpen(true)}>
            <ClipboardList aria-hidden /> Handover
          </Button>
        )}
        <Button type="submit">
          <Send aria-hidden /> Send
        </Button>
      </div>
      {error && (
        <p id="message-error" role="alert" className="mt-1.5 text-sm text-destructive">
          {error}
        </p>
      )}
      <HandoverDialog chatId={chatId} open={handoverOpen} onClose={() => setHandoverOpen(false)} />
    </form>
  );
}
