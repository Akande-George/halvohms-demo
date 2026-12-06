/**
 * One measure as horizontal bars: a single brand colour, the value written
 * beside each bar in text colour, and a hover title. Bars start at zero.
 */
export function BarList({ items, label, format = String }: { items: { key: string; name: string; value: number }[]; label: string; format?: (n: number) => string }) {
  const max = Math.max(...items.map((i) => i.value), 0);
  return (
    <ul aria-label={label} className="space-y-2.5">
      {items.map((item) => {
        const pct = max ? (item.value / max) * 100 : 0;
        return (
          <li key={item.key} className="grid grid-cols-[minmax(7rem,12rem)_1fr_7.5rem] items-center gap-3 text-sm" title={`${item.name}: ${format(item.value)}`}>
            <span className="truncate text-muted-foreground">{item.name}</span>
            <span className="h-3 rounded-r-[4px] bg-muted/60" aria-hidden>
              <span className="block h-full rounded-r-[4px] bg-primary transition-[width]" style={{ width: `${Math.max(pct, item.value ? 1.5 : 0)}%` }} />
            </span>
            <span className="text-right font-medium tabular-nums">{format(item.value)}</span>
          </li>
        );
      })}
    </ul>
  );
}
