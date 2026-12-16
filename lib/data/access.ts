/**
 * Access checks that combine the role permission map with facility scope,
 * HMO boundaries and break-glass emergency access.
 */
import type { BreakGlassGrant, FacilityScope, ID, Patient, Practitioner } from "@/lib/types";
import { can, canBreakGlass, canViewAllFacilities, type Action, type Resource } from "@/lib/permissions";
import { newId } from "@/lib/utils/ids";
import { richTextLength } from "@/lib/utils/rich-text";
import { addMinutesIso, nowIso } from "@/lib/utils/time";
import { PatientAccessError, PermissionError, RuleError } from "./errors";
import { activeOnly, listRecords } from "./records";
import { getSession, requireUser } from "./session";
import { writeCollection } from "./store";
import { logAudit } from "./audit";

/** How long a break-glass grant lasts. */
const BREAK_GLASS_MINUTES = 240;

/** Throw unless the signed-in user's role allows this. Returns the user. */
export function assertCan(resource: Resource, action: Action = "view"): Practitioner {
  const user = requireUser();
  if (!can(user, resource, action)) {
    throw new PermissionError(`Your role cannot ${action} ${resource.replace(/-/g, " ")}.`);
  }
  return user;
}

/** Facilities this person may work in. Group super admins get every active facility. */
export function allowedFacilityIds(user: Practitioner): ID[] {
  if (canViewAllFacilities(user.role)) {
    return activeOnly(listRecords("facilities")).map((f) => f.id);
  }
  // A closed facility drops out of everyone's list, but its records stay
  const open = new Set(activeOnly(listRecords("facilities")).map((f) => f.id));
  return user.facilityIds.filter((id) => open.has(id));
}

/**
 * Turn a facility scope into a list of facility ids the user may see.
 * With no scope given, uses the facility switcher's current value.
 * Asking for a facility the user is not assigned to returns an empty list.
 */
export function resolveScope(scope?: FacilityScope): ID[] {
  const user = requireUser();
  const allowed = allowedFacilityIds(user);
  const wanted = scope ?? getSession()?.activeFacility ?? "all";
  if (wanted === "all") return allowed;
  return allowed.includes(wanted) ? [wanted] : [];
}

/**
 * The single facility a new record belongs to: the one passed in, or the one
 * picked in the facility switcher. Throws if the user is on "All facilities"
 * and did not choose one, or picks a facility they are not assigned to.
 */
export function requireFacility(facilityId?: ID): ID {
  const user = requireUser();
  const chosen = facilityId ?? getSession()?.activeFacility;
  if (!chosen || chosen === "all") throw new RuleError("Choose a facility first.");
  if (!allowedFacilityIds(user).includes(chosen)) throw new PermissionError("You are not assigned to that facility.");
  return chosen;
}

/** Throw unless the record belongs to one of this user's facilities. */
export function assertFacilityAccess(user: Practitioner, facilityId: ID, what = "This record"): void {
  if (!allowedFacilityIds(user).includes(facilityId)) throw new PermissionError(`${what} is at a facility you are not assigned to.`);
}

/** True if the record's facility is inside the list. */
export function inFacilities(facilityId: ID | null, facilityIds: ID[]): boolean {
  return facilityId !== null && facilityIds.includes(facilityId);
}

/** For HMO reps: the payer they belong to. Everyone else: null (no payer filter). */
export function payerRestriction(user: Practitioner): ID | null {
  return user.role === "hmo-rep" ? (user.payerId ?? "none") : null;
}

/** Ids of patients enrolled with a payer (active coverage). */
export function enrolleeIds(payerId: ID): Set<ID> {
  return new Set(
    activeOnly(listRecords("coverages"))
      .filter((c) => c.payerId === payerId)
      .map((c) => c.patientId),
  );
}

export function hasActiveBreakGlass(userId: ID, patientId: ID): boolean {
  const now = nowIso();
  return listRecords("breakGlassGrants").some(
    (g) => g.userId === userId && g.patientId === patientId && g.expiresAt > now,
  );
}

/**
 * Minimum-access rule: may this user open this patient's record?
 *  - HMO reps: only their own enrollees.
 *  - Staff: only patients with an MRN at one of their facilities,
 *    unless they have an active break-glass grant.
 */
export function canAccessPatient(user: Practitioner, patient: Patient): boolean {
  const payerId = payerRestriction(user);
  if (payerId) return enrolleeIds(payerId).has(patient.id);
  const allowed = allowedFacilityIds(user);
  if (patient.mrns.some((m) => allowed.includes(m.facilityId))) return true;
  return hasActiveBreakGlass(user.id, patient.id);
}

/** Throw PatientAccessError unless the user may open this patient. */
export function assertPatientAccess(patient: Patient): Practitioner {
  const user = assertCan("patients", "view");
  if (!canAccessPatient(user, patient)) {
    throw new PatientAccessError(patient.id, canBreakGlass(user.role));
  }
  return user;
}

/**
 * Break-glass emergency access. A clinician opens a record outside their
 * facilities for a limited time. A reason is required and the event is logged
 * and flagged in the audit log for review.
 */
export function breakGlass(patientId: ID, reason: string): BreakGlassGrant {
  const user = requireUser();
  if (!canBreakGlass(user.role)) throw new PermissionError("Your role cannot use emergency access.");
  // The reason may be rich text: count only the words people can see
  if (richTextLength(reason) < 10) throw new RuleError("Please give a clear reason (at least 10 characters).");
  const grant: BreakGlassGrant = {
    id: newId("bg"),
    userId: user.id,
    patientId,
    reason: reason.trim(),
    grantedAt: nowIso(),
    expiresAt: addMinutesIso(new Date(), BREAK_GLASS_MINUTES),
  };
  writeCollection("breakGlassGrants", [...listRecords("breakGlassGrants"), grant]);
  logAudit({
    action: "break-glass",
    resourceType: "Patient",
    resourceId: patientId,
    patientId,
    reason: grant.reason,
    breakGlass: true,
    summary: "Emergency access granted for 4 hours",
  });
  return grant;
}
