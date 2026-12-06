"use client";

import { BillingDesk } from "@/components/organisms/billing/billing-desk";
import { RequirePermission } from "@/components/templates/require-permission";

/** Billing: bills to collect, today's payments and the price list. */
export default function BillingPage() {
  return (
    <RequirePermission resource="billing">
      <BillingDesk />
    </RequirePermission>
  );
}
