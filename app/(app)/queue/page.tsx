"use client";

import { QueueBoard } from "@/components/organisms/queue/queue-board";
import { RequirePermission } from "@/components/templates/require-permission";

/** Today's outpatient queue: check-in → vitals → doctor. */
export default function QueuePage() {
  return (
    <RequirePermission resource="queue">
      <QueueBoard />
    </RequirePermission>
  );
}
