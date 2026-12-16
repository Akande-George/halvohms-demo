"use client";

import { useState } from "react";
import { acknowledgeAnnouncement, type AnnouncementView } from "@/lib/data";
import { formatDateTime } from "@/lib/utils/time";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RichText } from "@/components/ui/rich-text";
import { counterText } from "./counter-text";

/** The full text of one notice. An urgent notice you have not acknowledged also has a "Got it" button. */
export function AnnouncementReader({ notice, onClose }: { notice: AnnouncementView | null; onClose: () => void }) {
  const [error, setError] = useState("");

  // Clear the error whenever the box closes, so it is not shown again next time
  function close() {
    setError("");
    onClose();
  }

  function gotIt() {
    if (!notice) return;
    try {
      acknowledgeAnnouncement(notice.id);
      close();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <Dialog open={!!notice} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto rounded-2xl sm:max-w-lg">
        {notice && (
          <>
            <DialogHeader>
              <DialogTitle>{notice.title}</DialogTitle>
              <DialogDescription>
                {notice.sender.name}, {notice.sender.label} · {formatDateTime(notice.sent)} · {notice.audienceLabel}
              </DialogDescription>
            </DialogHeader>
            {notice.urgent && <Badge variant="destructive">Urgent</Badge>}
            <RichText value={notice.text} className="text-sm leading-relaxed" />
            {notice.counts && <p className="text-xs text-muted-foreground">{counterText(notice)}</p>}
            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={close}>
                Close
              </Button>
              {notice.needsAck && <Button onClick={gotIt}>Got it</Button>}
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
