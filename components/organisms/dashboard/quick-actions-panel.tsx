import { quickActionsFor } from "@/lib/quick-actions";
import type { AccessLevel, RoleId } from "@/lib/types";
import { PanelCard } from "@/components/molecules/panel-card";
import { QuickActionTile } from "@/components/molecules/quick-action";

/** "Quick actions": the few things this role does most, as big shortcuts. */
export function QuickActionsPanel({ role, level }: { role: RoleId; level?: AccessLevel }) {
  const actions = quickActionsFor(role, level);
  if (actions.length === 0) return null;
  return (
    <PanelCard title="Quick actions" description="Shortcuts for your role">
      <div className="grid gap-2.5 px-5 pb-5 sm:grid-cols-2 lg:grid-cols-1">
        {actions.map((action) => (
          <QuickActionTile key={action.label} {...action} />
        ))}
      </div>
    </PanelCard>
  );
}
