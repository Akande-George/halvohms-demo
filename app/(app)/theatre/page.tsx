import { TheatreBoard } from "@/components/organisms/theatre/theatre-board";
import { RequirePermission } from "@/components/templates/require-permission";

/** Theatre schedule: operations by day and theatre, team, checklists and notes. */
export default function TheatrePage() {
  return (
    <RequirePermission resource="theatre">
      <TheatreBoard />
    </RequirePermission>
  );
}
