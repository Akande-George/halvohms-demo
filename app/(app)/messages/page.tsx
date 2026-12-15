"use client";

import { Suspense } from "react";
import { MessagesDesk } from "@/components/organisms/messages/messages-desk";
import { RequirePermission } from "@/components/templates/require-permission";

/** Staff chat. The desk reads ?chat= from the address, so it sits inside <Suspense> (Next.js 16 needs this). */
export default function MessagesPage() {
  return (
    <RequirePermission resource="messages">
      <Suspense>
        <MessagesDesk />
      </Suspense>
    </RequirePermission>
  );
}
