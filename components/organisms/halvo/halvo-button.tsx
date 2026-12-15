"use client";

import type { ComponentProps } from "react";
import { cn } from "@/lib/utils/cn";
import { HalvoAvatar } from "./halvo-avatar";

/**
 * The "Ask Halvo" button fixed in the bottom-right corner: Halvo's robot-doctor face
 * in an indigo circle (56 px), with a teal "online" dot. On wide screens it grows into
 * a pill with the name. It lifts a little on hover and the robot blinks now and then;
 * both stop when the device asks for less motion.
 * It is the dialog's trigger, so focus comes back here when the chat closes.
 */
export function HalvoButton({ className, ...props }: ComponentProps<"button">) {
  return (
    <button
      type="button"
      aria-label="Ask Halvo"
      data-halvo-button=""
      {...props}
      className={cn(
        "group fixed right-4 bottom-4 z-40 inline-flex size-14 items-center justify-center gap-2 rounded-full bg-primary text-sm font-semibold text-primary-foreground shadow-lg ring-1 ring-black/5 outline-none",
        "transition-[background-color,transform] hover:bg-primary-strong motion-safe:hover:-translate-y-0.5 focus-visible:ring-4 focus-visible:ring-ring/50 lg:w-auto lg:pr-5 lg:pl-1.5 print:hidden",
        className,
      )}
    >
      <span className="relative">
        <HalvoAvatar size={44} blink />
        {/* "Online" dot */}
        <span aria-hidden className="absolute right-0 bottom-1 size-2.5 rounded-full bg-[#36B7A5] ring-2 ring-primary" />
      </span>
      <span className="hidden lg:inline">Ask Halvo</span>
    </button>
  );
}
