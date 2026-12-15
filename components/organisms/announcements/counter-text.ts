import type { AnnouncementView } from "@/lib/data";

/** "Acknowledged by 3 of 40" for urgent notices, "Read by 3 of 40" for routine ones. Empty when the person may not see counts. */
export function counterText(n: AnnouncementView): string {
  if (!n.counts) return "";
  return n.urgent ? `Acknowledged by ${n.counts.acknowledged} of ${n.counts.total}` : `Read by ${n.counts.read} of ${n.counts.total}`;
}
