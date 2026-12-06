/**
 * Staff (FHIR Practitioner): lists, the demo role picker and licence alerts.
 */
import type { FacilityScope, ID, Practitioner, RoleId } from "@/lib/types";
import { daysUntil } from "@/lib/utils/time";
import { assertCan, resolveScope } from "./access";
import { logAudit } from "./audit";
import { NotFoundError } from "./errors";
import { activeOnly, findRecord, listRecords, updateRecord } from "./records";

/** "Dr Kehinde Oyelaran" */
export function staffName(p: Pick<Practitioner, "name">): string {
  return [p.name.prefix, p.name.given, p.name.family].filter(Boolean).join(" ");
}

export function getPractitioner(id: ID): Practitioner {
  const practitioner = findRecord("practitioners", id);
  if (!practitioner) throw new NotFoundError("Staff member", id);
  return practitioner;
}

export function getStaff(filter: { scope?: FacilityScope; role?: RoleId; search?: string } = {}): Practitioner[] {
  const ids = resolveScope(filter.scope);
  const q = filter.search?.trim().toLowerCase();
  return activeOnly(listRecords("practitioners"))
    .filter((p) => p.role !== "hmo-rep" && p.facilityIds.some((f) => ids.includes(f)))
    .filter((p) => !filter.role || p.role === filter.role)
    .filter((p) => !q || staffName(p).toLowerCase().includes(q) || p.staffNumber.toLowerCase().includes(q) || p.title.toLowerCase().includes(q))
    .sort((a, b) => a.name.family.localeCompare(b.name.family));
}

/**
 * One staff member per role, for the "Try the demo" role picker.
 * Works without signing in. Prefers the Ilorin main hospital.
 */
export function getDemoUsers(): Practitioner[] {
  const active = activeOnly(listRecords("practitioners")).filter((p) => p.employmentStatus === "active");
  const byRole = new Map<RoleId, Practitioner>();
  for (const p of active) {
    const current = byRole.get(p.role);
    if (!current || (!current.facilityIds.includes("fac-ilr") && p.facilityIds.includes("fac-ilr"))) byRole.set(p.role, p);
  }
  return [...byRole.values()];
}

export interface LicenceAlert {
  practitioner: Practitioner;
  daysLeft: number;
  level: "expired" | "expiring";
}

/** Licences that have expired or expire within `withinDays` days. Soonest first. */
export function getLicenceAlerts(scope?: FacilityScope, withinDays = 90): LicenceAlert[] {
  const ids = resolveScope(scope);
  return activeOnly(listRecords("practitioners"))
    .filter((p) => p.licence && p.facilityIds.some((f) => ids.includes(f)))
    .map((p) => {
      const daysLeft = daysUntil(p.licence!.expiryDate);
      return { practitioner: p, daysLeft, level: daysLeft < 0 ? "expired" : "expiring" } as LicenceAlert;
    })
    .filter((a) => a.daysLeft <= withinDays)
    .sort((a, b) => a.daysLeft - b.daysLeft);
}

export function updatePractitioner(
  id: ID,
  patch: Partial<Pick<Practitioner, "phone" | "email" | "title" | "facilityIds" | "departmentId" | "licence" | "twoFactorEnabled" | "employmentStatus" | "role">>,
): Practitioner {
  const user = assertCan("hr", "update");
  const updated = updateRecord("practitioners", id, patch, user.id);
  logAudit({ action: "update", resourceType: "Practitioner", resourceId: id, summary: `Updated staff record for ${staffName(updated)}` });
  return updated;
}
