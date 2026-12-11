import type { AmbulanceTrip, TripPriority } from "@/lib/types";
import type { Tone } from "@/components/atoms/status-badge";

/** Red, amber and green calls, as the badge colour. */
export const PRIORITY_TONE: Record<TripPriority, Tone> = { red: "danger", amber: "warn", green: "ok" };

/** Status badge colour: waiting stands out, finished trips are calm. */
export function statusTone(status: AmbulanceTrip["tripStatus"]): Tone {
  if (status === "awaiting-dispatch") return "danger";
  if (status === "handed-over" || status === "no-transport") return "ok";
  if (status === "cancelled") return "neutral";
  return "info";
}
