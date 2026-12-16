"use client";

import { Megaphone } from "lucide-react";
import type { AnnouncementView } from "@/lib/data";
import { formatDateTime } from "@/lib/utils/time";
import { richTextToPlain } from "@/lib/utils/rich-text"; // the card shows a short preview, so no formatting tags
import { EmptyState } from "@/components/molecules/empty-state";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { counterText } from "./counter-text";

/** One card for each notice. Opening a card is handled by the page. */
export function AnnouncementList({ notices, onOpen }: { notices: AnnouncementView[] | undefined; onOpen: (n: AnnouncementView) => void }) {
  if (!notices) {
    return (
      <div aria-busy="true" className="space-y-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
    );
  }
  if (notices.length === 0) {
    return (
      <EmptyState icon={Megaphone} title="No announcements">
        Notices from your facility or the group will show here.
      </EmptyState>
    );
  }
  return (
    <ul className="space-y-3">
      {notices.map((n) => (
        <li key={n.id}>
          <button
            type="button"
            onClick={() => onOpen(n)}
            className="block w-full rounded-xl border bg-card p-4 text-left shadow-xs outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex flex-wrap items-center gap-2">
              {n.urgent && <Badge variant="destructive">Urgent</Badge>}
              <Badge variant="secondary">{n.audienceLabel}</Badge>
              {!n.read && <Badge>New</Badge>}
              <span className="ml-auto text-xs text-muted-foreground">{formatDateTime(n.sent)}</span>
            </span>
            <span className={`mt-2 block text-base ${n.read ? "font-medium" : "font-semibold"}`}>{n.title}</span>
            <span className="mt-1 line-clamp-2 block text-sm text-muted-foreground">{richTextToPlain(n.text)}</span>
            <span className="mt-2 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
              <span>From {n.sender.name}</span>
              {n.counts && <span className="font-medium">{counterText(n)}</span>}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
