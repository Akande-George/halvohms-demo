"use client";

import { BloodBankBoard } from "@/components/organisms/blood-bank/blood-bank-board";
import { RequirePermission } from "@/components/templates/require-permission";

/** Blood bank: stock by blood group, screening, crossmatch and issue. */
export default function BloodBankPage() {
  return (
    <RequirePermission resource="blood-bank">
      <BloodBankBoard />
    </RequirePermission>
  );
}
