/**
 * The demo "sign in". Picking a role on the demo page signs you in as a
 * seeded staff member with that role. In the real product this is replaced
 * by proper authentication (with two-factor for clinicians).
 */
import type { FacilityScope, ID, Practitioner, Session } from "@/lib/types";
import { canViewAllFacilities } from "@/lib/permissions";
import { nowIso } from "@/lib/utils/time";
import { NotSignedInError, PermissionError } from "./errors";
import { findRecord } from "./records";
import { readSetting, writeSetting } from "./store";
import { logAudit } from "./audit";

const SESSION_KEY = "session";

export function getSession(): Session | null {
  return readSetting<Session>(SESSION_KEY);
}

/** The signed-in staff member, or null. */
export function getCurrentUser(): Practitioner | null {
  const session = getSession();
  if (!session) return null;
  return findRecord("practitioners", session.practitionerId) ?? null;
}

/** The signed-in staff member. Throws if nobody is signed in. */
export function requireUser(): Practitioner {
  const user = getCurrentUser();
  if (!user) throw new NotSignedInError();
  return user;
}

export function signInAs(practitionerId: ID): Session {
  const user = findRecord("practitioners", practitionerId);
  if (!user) throw new NotSignedInError();
  const session: Session = {
    practitionerId: user.id,
    role: user.role,
    // Group admins start on the consolidated view; everyone else on their first facility
    activeFacility: canViewAllFacilities(user.role) ? "all" : user.facilityIds[0],
    signedInAt: nowIso(),
  };
  writeSetting(SESSION_KEY, session);
  logAudit({ action: "sign-in", resourceType: "Session", summary: `${user.name.given} ${user.name.family} signed in` });
  return session;
}

export function signOut(): void {
  if (getSession()) logAudit({ action: "sign-out", resourceType: "Session", summary: "Signed out" });
  writeSetting(SESSION_KEY, null);
}

/** Change the facility switcher. Only group admins may pick "all". */
export function setActiveFacility(scope: FacilityScope): Session {
  const session = getSession();
  const user = getCurrentUser();
  if (!session || !user) throw new NotSignedInError();
  if (scope === "all" && !canViewAllFacilities(user.role)) {
    throw new PermissionError("Only group admins can view all facilities.");
  }
  if (scope !== "all" && !canViewAllFacilities(user.role) && !user.facilityIds.includes(scope)) {
    throw new PermissionError("You are not assigned to that facility.");
  }
  const next: Session = { ...session, activeFacility: scope };
  writeSetting(SESSION_KEY, next);
  return next;
}
