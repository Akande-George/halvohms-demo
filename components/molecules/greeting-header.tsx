import type { ReactNode } from "react";

/** The friendly dashboard header: "Good morning, / Halimat", a line about today, and the date on the right. */
export function GreetingHeader({ greeting, name, subtitle, weekday, date, extra }: { greeting: string; name: string; subtitle: ReactNode; weekday: string; date: string; extra?: ReactNode }) {
  return (
    <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-base text-muted-foreground">{greeting},</p>
        <h1 className="mt-0.5 text-3xl font-bold tracking-tight text-foreground md:text-[2.15rem]">{name}</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">{subtitle}</p>
      </div>
      <div className="text-right">
        <p className="text-sm text-muted-foreground">{weekday}</p>
        <p className="text-lg font-semibold tracking-tight text-foreground">{date}</p>
        {extra}
      </div>
    </header>
  );
}
