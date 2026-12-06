import { FacilitiesDesk } from "@/components/organisms/admin/facilities-desk";
import { RequirePermission } from "@/components/templates/require-permission";

/** Facility management: the group's hospitals and clinics, with departments and wards. */
export default function FacilitiesPage() {
  return (
    <RequirePermission resource="facilities">
      <FacilitiesDesk />
    </RequirePermission>
  );
}
