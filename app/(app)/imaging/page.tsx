import { ImagingBoard } from "@/components/organisms/imaging/imaging-board";
import { RequirePermission } from "@/components/templates/require-permission";

/** Imaging work list: scan → report → sign off. */
export default function ImagingPage() {
  return (
    <RequirePermission resource="imaging">
      <ImagingBoard />
    </RequirePermission>
  );
}
