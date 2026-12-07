import { ImmunisationClinic } from "@/components/organisms/immunisations/immunisation-clinic";
import { RequirePermission } from "@/components/templates/require-permission";

/** Immunisation clinic: who is due or overdue for vaccines. */
export default function ImmunisationsPage() {
  return (
    <RequirePermission resource="immunisations">
      <ImmunisationClinic />
    </RequirePermission>
  );
}
