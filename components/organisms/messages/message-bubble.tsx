"use client";

import { Trash2 } from "lucide-react";
import { removeMessage, type MessageView } from "@/lib/data";
import { dayLabel, formatDateTime, formatTime, lagosDate } from "@/lib/utils/time";
import { cn } from "@/lib/utils/cn";
import { useConfirm } from "@/components/molecules/confirm-provider";
import { Button } from "@/components/ui/button";
import { SenderAvatar } from "./sender-avatar";
import { senderColour } from "./sender-colour";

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
            <p className="text-xs font-semibold tracking-wide uppercase opacity-80">{label}</p>
            <p className="whitespace-pre-wrap">{handover.note[key]}</p>
          </div>
        ))}
      </div>
    );
  }
  return <p className="whitespace-pre-wrap">{message.text}</p>;
}

const RUN_MINUTES = 5;

/** Swap requests and system notices are plain centred lines, not bubbles. */
function isNotice(m: MessageView) {
  return !m.removed && (m.category === "swap" || m.category === "system");
}

/** True when this message continues the previous one: same sender, within 5 minutes, same day, no notice between. */
function continuesRun(message: MessageView, previous?: MessageView) {
  if (!previous || isNotice(previous) || isNotice(message)) return false;
  if (previous.mine !== message.mine || previous.sender?.id !== message.sender?.id) return false;
  if (lagosDate(previous.sent) !== lagosDate(message.sent)) return false;
  return new Date(message.sent).getTime() - new Date(previous.sent).getTime() <= RUN_MINUTES * 60_000;
}

/** One message in a thread. This is the only place that decides how a message looks. `previous` is the message above it. */
export function MessageBubble({ message, previous }: { message: MessageView; previous?: MessageView }) {
  const confirm = useConfirm();
  const newDay = !previous || lagosDate(previous.sent) !== lagosDate(message.sent);
  const inRun = !newDay && continuesRun(message, previous);

  const divider = newDay ? (
    <li role="separator" aria-label={dayLabel(message.sent)} className="mt-4 mb-3 flex justify-center first:mt-0">
      <span className="rounded-full bg-muted px-3 py-0.5 text-xs font-medium text-muted-foreground">{dayLabel(message.sent)}</span>
    </li>
  ) : null;

  if (isNotice(message)) {
    return (
      <>
        {divider}
        <li className="my-3 text-center text-xs text-muted-foreground">
          {message.text ?? (message.category === "swap" ? "Shift swap request" : "")}{" "}
          <time dateTime={message.sent} title={formatDateTime(message.sent)} className="text-faint-foreground">
            {formatTime(message.sent)}
          </time>
        </li>
      </>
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

  const sender = message.sender;
  const colour = sender ? senderColour(sender.id) : undefined;
  const showHeader = !message.mine && !!sender && !inRun;

  return (
    <>
      {divider}
      <li className={cn("group flex gap-2", message.mine ? "justify-end" : "justify-start", inRun ? "mt-0.5" : divider ? "mt-0" : "mt-3.5 first:mt-0")}>
        {/* Others: avatar column. Only the first message of a run shows the avatar; the rest keep the space. */}
        {!message.mine && sender && (inRun ? <span className="w-8 shrink-0" aria-hidden /> : <SenderAvatar id={sender.id} name={sender.name} />)}
        <div className={cn("flex min-w-0 max-w-[80%] items-center gap-1", message.mine && "flex-row-reverse")}>
          <div className="min-w-0">
            {showHeader && sender && colour && (
              <p className="mb-0.5 px-1 text-xs">
                <span className={cn("font-semibold", colour.name)}>{sender.name}</span>
                <span className="text-muted-foreground"> · {sender.label}</span>
              </p>
            )}
            <div
              className={cn(
                "rounded-2xl px-3.5 py-2 text-sm break-words",
                message.removed
                  ? "bg-muted text-muted-foreground italic"
                  : message.mine
                    ? "bg-primary text-primary-foreground"
                    : cn(colour?.bubble ?? "bg-muted", "text-foreground"),
              )}
            >
              {message.removed ? <p>Message removed</p> : <Body message={message} />}
              <time
                dateTime={message.sent}
                title={formatDateTime(message.sent)}
                className={cn("mt-1 block text-right text-[11px] leading-none", message.mine && !message.removed ? "text-primary-foreground/80" : "text-muted-foreground")}
              >
                {formatTime(message.sent)}
              </time>
            </div>
          </div>
          {message.mine && !message.removed && (
            // Hidden until hover on devices that have hover; always visible on touch screens
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label="Remove message"
              onClick={remove}
              className="text-muted-foreground focus-visible:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100"
            >
              <Trash2 aria-hidden />
            </Button>
          )}
        </div>
      </li>
    </>
  );
}
