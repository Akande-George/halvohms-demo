"use client";

import { AnnouncementsDesk } from "@/components/organisms/announcements/announcements-desk";
import { RequirePermission } from "@/components/templates/require-permission";

/** Notices from the group, a facility or a department. */
export default function AnnouncementsPage() {
  return (
    <RequirePermission resource="announcements">
      <AnnouncementsDesk />
    </RequirePermission>
  );
}
