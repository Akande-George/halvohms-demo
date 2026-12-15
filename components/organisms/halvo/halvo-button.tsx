"use client";

import type { ComponentProps } from "react";
import { MessageCircleQuestion } from "lucide-react";
import { cn } from "@/lib/utils/cn";

/**
 * The round "Ask Halvo" button fixed in the bottom-right corner.
 * Icon and name on wide screens, icon only on phones and tablets so it covers less.
 * It is used as the dialog's trigger, so focus comes back here when the chat closes.
 */
export function HalvoButton({ className, ...props }: ComponentProps<"button">) {
  return (
    <button
      type="button"
      aria-label="Ask Halvo"
      {...props}
      className={cn(
        "fixed right-4 bottom-4 z-40 inline-flex size-12 items-center justify-center gap-2 rounded-full bg-primary text-sm font-semibold text-primary-foreground shadow-lg ring-1 ring-black/5 transition-colors outline-none",
        "hover:bg-primary-strong focus-visible:ring-4 focus-visible:ring-ring/50 lg:w-auto lg:px-5 print:hidden",
        className,
      )}
    >
      <MessageCircleQuestion aria-hidden className="size-5 shrink-0" />
      <span className="hidden lg:inline">Ask Halvo</span>
    </button>
  );
}
