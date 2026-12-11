import type { DoseState } from "@/lib/data";
import type { Tone } from "@/components/atoms/status-badge";

/** Words and colours for each dose state, shared by the calendar and the lists. */
export const DOSE_STATE: Record<DoseState, { label: string; tone: Tone; cell: string }> = {
  given: { label: "Given", tone: "ok", cell: "bg-success text-white" },
  due: { label: "Due today", tone: "brand", cell: "bg-primary text-primary-foreground" },
  missed: { label: "Missed", tone: "danger", cell: "bg-destructive text-white" },
  upcoming: { label: "Coming up", tone: "neutral", cell: "border-2 border-primary/60 text-foreground" },
  cancelled: { label: "Cancelled", tone: "neutral", cell: "bg-muted text-muted-foreground line-through" },
};
