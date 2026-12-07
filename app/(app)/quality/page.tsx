"use client";

import { QualityDesk } from "@/components/organisms/quality/quality-desk";
import { RequirePermission } from "@/components/templates/require-permission";

/** Quality and patient safety: how care is going, and the incident and feedback log. */
export default function QualityPage() {
  return (
    <RequirePermission resource="quality">
      <QualityDesk />
    </RequirePermission>
  );
}
