import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

/** Small uppercase label above a group: "Patient care", "Management". */
export function SectionLabel({ children, className, id, as: Tag = "p" }: { children: ReactNode; className?: string; id?: string; as?: "p" | "h2" }) {
  return (
    <Tag id={id} className={cn("text-[11px] font-semibold tracking-wider text-faint-foreground uppercase", className)}>
      {children}
    </Tag>
  );
}
