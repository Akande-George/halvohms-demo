import type { TheatreBooking } from "@/lib/types";

/** Plain words and a colour for each booking status. */
export const STATUS: Record<TheatreBooking["bookingStatus"], { label: string; tone: "info" | "warn" | "ok" | "neutral" | "danger" }> = {
  scheduled: { label: "Scheduled", tone: "info" },
  "in-theatre": { label: "In theatre", tone: "warn" },
  completed: { label: "Completed", tone: "ok" },
  postponed: { label: "Postponed", tone: "neutral" },
  cancelled: { label: "Cancelled", tone: "danger" },
};
