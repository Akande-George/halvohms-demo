import type { TrendRow } from "@/lib/data";
import { cn } from "@/lib/utils/cn";
import { formatDateTime } from "@/lib/utils/time";

/** The last four readings of each vital sign, oldest on the left, so a trend is easy to see. */
export function TrendTable({ trend }: { trend: TrendRow[] }) {
  const columns = Math.max(0, ...trend.map((t) => t.readings.length));
  if (columns === 0) return <p className="text-sm text-muted-foreground">No vital signs recorded in this stay.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <caption className="sr-only">Vital signs, oldest to newest</caption>
        <thead>
          <tr className="text-left text-xs text-muted-foreground">
            <th scope="col" className="py-1 pr-3 font-medium">
              Sign
            </th>
            {Array.from({ length: columns }, (_, i) => (
              <th key={i} scope="col" className="px-2 py-1 text-right font-medium whitespace-nowrap">
                {i === columns - 1 ? "Latest" : `${columns - 1 - i} before`}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {trend.map((row) => {
            // Line up readings to the right, so "Latest" is always the last column
            const cells = [...Array(columns - row.readings.length).fill(null), ...row.readings];
            return (
              <tr key={row.label} className="border-t">
                <th scope="row" className="py-1.5 pr-3 text-left font-medium whitespace-nowrap">
                  {row.label} <span className="text-xs font-normal text-muted-foreground">{row.unit}</span>
                </th>
                {cells.map((r, i) => (
                  <td key={i} className={cn("px-2 py-1.5 text-right tabular-nums", r?.abnormal && "font-semibold text-destructive-foreground")} title={r ? formatDateTime(r.at) : undefined}>
                    {r ? (
                      <>
                        {r.value}
                        {r.abnormal && <span className="sr-only"> (abnormal)</span>}
                      </>
                    ) : (
                      <span className="text-muted-foreground">–</span>
                    )}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
