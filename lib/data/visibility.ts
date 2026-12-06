/**
 * One shared rule for "may this user see a record from another facility?".
 * Used by the patient chart and the consultation screen, so both hide the
 * same things (Nigeria Data Protection Act: minimum access).
 */
import type { ID, Patient, Practitioner } from "@/lib/types";
import { allowedFacilityIds, hasActiveBreakGlass, payerRestriction } from "./access";
import { activeOnly, listRecords } from "./records";

export interface RecordVisibility {
  /** The patient agreed to share their record across the group's facilities */
  shared: boolean;
  /** The user is in through break-glass (not registered at any of their facilities) */
  emergencyAccess: boolean;
  /** True if a record written at this facility may be shown */
  canSee: (facilityId: ID | null) => boolean;
}

export function recordVisibility(user: Practitioner, patient: Patient): RecordVisibility {
  const myFacilities = allowedFacilityIds(user);
  const payerId = payerRestriction(user);
  const emergencyAccess = !payerId && !patient.mrns.some((m) => myFacilities.includes(m.facilityId)) && hasActiveBreakGlass(user.id, patient.id);
  const shared = activeOnly(listRecords("consents")).some(
    (c) => c.patientId === patient.id && c.purpose === "share-across-facilities" && c.consentStatus === "active",
  );
  return {
    shared,
    emergencyAccess,
    // HMO reps are limited by payer elsewhere; break-glass shows the whole record on purpose
    canSee: (facilityId) => shared || emergencyAccess || payerId !== null || facilityId === null || myFacilities.includes(facilityId),
  };
}
