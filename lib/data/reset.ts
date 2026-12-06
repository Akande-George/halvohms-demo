/**
 * "Reset demo data": throw away every change and load a fresh copy of the
 * seed. The signed-in user stays signed in (staff ids never change between
 * seeds), and the reset itself is written to the new audit log.
 */
import { logAudit } from "./audit";
import { getSeededAt, reseed } from "./store";
import { getSession } from "./session";

export function resetDemoData(): void {
  reseed();
  if (getSession()) logAudit({ action: "reset", resourceType: "Database", facilityId: null, summary: "Reset demo data to the starting point" });
}

/** When the current demo data was created, for "Data reset 2 hours ago". */
export function getDemoDataCreatedAt(): string | null {
  return getSeededAt();
}
