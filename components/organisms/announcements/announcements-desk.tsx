"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { canAnnounce, getAnnouncements, markAnnouncementRead, type AnnouncementView } from "@/lib/data";
import { useData, useSession } from "@/lib/hooks/use-data";
import { ErrorState } from "@/components/molecules/error-state";
import { PageHeader } from "@/components/molecules/page-header";
import { Button } from "@/components/ui/button";
import { AnnouncementDialog } from "./announcement-dialog";
import { AnnouncementList } from "./announcement-list";
import { AnnouncementReader } from "./announcement-reader";

/** Notices for me, newest first (unacknowledged urgent ones on top). */
export function AnnouncementsDesk() {
  const { session } = useSession();
  const scope = session?.activeFacility ?? "all";
  const { data: notices, error } = useData(() => getAnnouncements(scope), [scope]);
  const { data: mayPost } = useData(() => canAnnounce());
  const [writing, setWriting] = useState(false);
  const [reading, setReading] = useState<AnnouncementView | null>(null);

  // Opening a card is the user's own action, so it is fine to record that they read it
  function open(n: AnnouncementView) {
    try {
      markAnnouncementRead(n.id);
    } catch {
      // Reading still works if the receipt cannot be saved
    }
    setReading(n);
  }

  return (
    <>
      <PageHeader
        title="Announcements"
        description="Notices from the group, your facility and your department."
        actions={
          mayPost ? (
            <Button onClick={() => setWriting(true)}>
              <Plus aria-hidden /> New announcement
            </Button>
          ) : undefined
        }
      />
      {error ? <ErrorState error={error} /> : <AnnouncementList notices={notices} onOpen={open} />}
      <AnnouncementDialog open={writing} onClose={() => setWriting(false)} />
      <AnnouncementReader notice={reading} onClose={() => setReading(null)} />
    </>
  );
}
