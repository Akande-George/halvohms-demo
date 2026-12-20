import type { BloodStockCell } from "@/lib/data";
import { BLOOD_COMPONENTS, BLOOD_GROUPS } from "@/lib/codes/blood";
import { cn } from "@/lib/utils/cn";

/**
 * Units ready to use (screened, not reserved, not expired) by blood group
 * and component. A cell below its minimum is shown in red so the lab knows
 * to order more or call donors.
 */
export function BloodStockGrid({ stock }: { stock: BloodStockCell[] }) {
  const cell = (group: string, component: string) => stock.find((s) => s.group === group && s.component === component)!;
  return (
    <div className="scroll-quiet overflow-x-auto rounded-2xl bg-card shadow-soft ring-1 ring-border">
      <table className="w-full min-w-[40rem] text-sm">
        <caption className="px-5 pt-4 pb-2 text-left text-sm font-semibold">Ready to use, by blood group</caption>
        <thead>
          <tr className="border-b text-xs text-muted-foreground">
            <th scope="col" className="px-5 py-2 text-left font-medium">
              Component
            </th>
            {BLOOD_GROUPS.map((g) => (
              <th key={g} scope="col" className="px-2 py-2 text-center font-semibold text-foreground">
                {g}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {BLOOD_COMPONENTS.map((component) => (
            <tr key={component.id}>
              <th scope="row" className="px-5 py-2 text-left font-normal">
                {component.name}
              </th>
              {BLOOD_GROUPS.map((group) => {
                const c = cell(group, component.id);
                return (
                  <td key={group} className="px-2 py-1.5 text-center">
                    <span
                      className={cn(
                        "inline-grid h-8 min-w-9 place-items-center rounded-lg px-2 font-semibold tabular-nums",
                        c.low ? "bg-destructive-tint text-destructive-foreground ring-1 ring-destructive/30" : c.available === 0 ? "text-muted-foreground" : "bg-muted/60",
                      )}
                    >
                      {c.available}
                      {c.low && <span className="sr-only"> (low: keep at least {c.minimum})</span>}
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="px-5 pt-1 pb-4 text-xs text-muted-foreground">Red means below the minimum the bank keeps for that group.</p>
    </div>
  );
}
