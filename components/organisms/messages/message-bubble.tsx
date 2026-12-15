"use client";

import { Trash2 } from "lucide-react";
import { removeMessage, type MessageView } from "@/lib/data";
import { formatDateTime } from "@/lib/utils/time";
import { cn } from "@/lib/utils/cn";
import { useConfirm } from "@/components/molecules/confirm-provider";
import { Button } from "@/components/ui/button";

const SBAR = [
  ["situation", "Situation"],
  ["background", "Background"],
  ["assessment", "Assessment"],
  ["recommendation", "Recommendation"],
] as const;

/** What is inside the bubble. Handover and swap cards will replace the plain versions here later. */
function Body({ message }: { message: MessageView }) {
  const { handover } = message;
  if (handover) {
    if ("hidden" in handover) return <p className="italic">A shift handover about a patient you cannot open.</p>;
    return (
      <div className="space-y-2">
        <p className="font-semibold">
          Shift handover{handover.patient ? `: ${handover.patient.name} (${handover.patient.mrn})` : ""}
        </p>
        {SBAR.map(([key, label]) => (
          <div key={key}>
            <h4 className="text-xs font-semibold tracking-wide uppercase opacity-80">{label}</h4>
            <p className="whitespace-pre-wrap">{handover.note[key]}</p>
          </div>
        ))}
      </div>
    );
  }
  return <p className="whitespace-pre-wrap">{message.text}</p>;
}

/** One message in a thread. This is the only place that decides how a message looks. */
export function MessageBubble({ message }: { message: MessageView }) {
  const confirm = useConfirm();

  // Swap requests and system notices are a simple centred line
  if (!message.removed && (message.category === "swap" || message.category === "system")) {
    return (
      <li className="my-1 text-center text-xs text-muted-foreground">
        {message.text ?? (message.category === "swap" ? "Shift swap request" : "")} <span className="text-faint-foreground">{formatDateTime(message.sent)}</span>
      </li>
    );
  }

  async function remove() {
    const ok = await confirm({
      title: "Remove this message?",
      description: "Everyone in the chat will see 'Message removed' instead. It stays on record, marked as removed.",
      confirmLabel: "Remove message",
      kind: "archive",
    });
    if (ok) removeMessage(message.id);
  }

  return (
    <li className={cn("flex flex-col", message.mine ? "items-end" : "items-start")}>
      {!message.mine && message.sender && (
        <p className="mb-0.5 px-1 text-xs text-muted-foreground">
          <span className="font-medium text-foreground">{message.sender.name}</span>, {message.sender.label}
        </p>
      )}
      <div
        className={cn(
          "max-w-[85%] rounded-2xl px-3.5 py-2 text-sm break-words",
          message.removed ? "bg-muted text-muted-foreground italic" : message.mine ? "bg-primary text-primary-foreground" : "border bg-card text-foreground",
        )}
      >
        {message.removed ? "Message removed" : <Body message={message} />}
      </div>
      <div className="mt-0.5 flex items-center gap-2 px-1 text-xs text-muted-foreground">
        <span>{formatDateTime(message.sent)}</span>
        {message.mine && !message.removed && (
          <Button variant="ghost" size="xs" onClick={remove}>
            <Trash2 aria-hidden /> Remove
          </Button>
        )}
      </div>
    </li>
  );
}
