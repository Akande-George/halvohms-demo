/**
 * Blood bank inventory: what is on the shelf, by blood group and component,
 * with low-stock and expiry alerts. The actions (receive, screen,
 * crossmatch, issue, discard) are in blood-units.ts.
 */
import type { BloodComponent, BloodGroup, BloodUnit, Encounter, FacilityScope, ID } from "@/lib/types";
import { BLOOD_COMPONENTS, BLOOD_GROUPS, bloodComponent, minUnitsFor } from "@/lib/codes/blood";
import { assertCan, assertFacilityAccess, inFacilities, resolveScope } from "./access";
import { patientBrief, type PatientBrief } from "./front-office";
import { activeOnly, findRecord, listRecords } from "./records";
import { staffName } from "./staff";

const DAY = 86_400_000;
/** Units that expire within this many days are flagged so they are used first */
export const EXPIRY_WARNING_DAYS = 3;

/** One unit, ready to show. */
export interface BloodUnitRow {
  unit: BloodUnit;
  componentName: string;
  facilityName: string;
  /** Past its expiry date but not yet discarded */
  expired: boolean;
  /** Days left before expiry (0 on the last day) */
  daysLeft: number;
  expiresSoon: boolean;
  /** The patient it is crossmatched for or was issued to */
  patient?: PatientBrief;
  /** The crossmatch has lapsed (over 72 hours) */
  reservationLapsed: boolean;
  byName?: string;
}

/** Available units of one group and component, against the minimum. */
export interface BloodStockCell {
  group: BloodGroup;
  component: BloodComponent;
  available: number;
  minimum: number;
  low: boolean;
}

export interface BloodBankBoard {
  stock: BloodStockCell[];
  quarantine: BloodUnitRow[];
  available: BloodUnitRow[];
  reserved: BloodUnitRow[];
  /** Issued or discarded in the last 30 days */
  history: BloodUnitRow[];
  lowStock: BloodStockCell[];
  expiringSoon: number;
  expired: number;
}

const nameOf = (id?: ID) => {
  const p = id ? findRecord("practitioners", id) : undefined;
  return p ? staffName(p) : undefined;
};

export function toBloodUnitRow(unit: BloodUnit, now = Date.now()): BloodUnitRow {
  const msLeft = Date.parse(unit.expiresAt) - now;
  const onShelf = unit.unitStatus === "available" || unit.unitStatus === "reserved" || unit.unitStatus === "quarantine";
  const patientId = unit.issue?.patientId ?? unit.reservation?.patientId;
  const patient = patientId ? findRecord("patients", patientId) : undefined;
  return {
    unit,
    componentName: bloodComponent(unit.component).name,
    facilityName: findRecord("facilities", unit.facilityId)?.name ?? "",
    expired: onShelf && msLeft <= 0,
    daysLeft: Math.max(0, Math.floor(msLeft / DAY)),
    expiresSoon: onShelf && msLeft > 0 && msLeft <= EXPIRY_WARNING_DAYS * DAY,
    patient: patient ? patientBrief(patient, unit.facilityId) : undefined,
    reservationLapsed: unit.unitStatus === "reserved" && !!unit.reservation && Date.parse(unit.reservation.expiresAt) <= now,
    byName: nameOf(unit.issue?.by ?? unit.discard?.by ?? unit.reservation?.by ?? unit.screening?.by ?? unit.createdBy),
  };
}

/** Units in the facilities in scope (one facility, or all the user may see). */
function unitsIn(scope?: FacilityScope): BloodUnit[] {
  const ids = resolveScope(scope);
  return activeOnly(listRecords("bloodUnits")).filter((u) => inFacilities(u.facilityId, ids));
}

/** Soonest to expire first, so staff use the oldest bag before it goes out of date. */
const byExpiry = (a: BloodUnitRow, b: BloodUnitRow) => a.unit.expiresAt.localeCompare(b.unit.expiresAt);

/** The blood bank page: stock by group, the units in each step, and alerts. */
export function getBloodBank(scope?: FacilityScope): BloodBankBoard {
  assertCan("blood-bank", "view");
  const now = Date.now();
  const rows = unitsIn(scope).map((u) => toBloodUnitRow(u, now));
  const usable = rows.filter((r) => r.unit.unitStatus === "available" && !r.expired);
  const stock = BLOOD_COMPONENTS.flatMap((component) =>
    BLOOD_GROUPS.map((group) => {
      const available = usable.filter((r) => r.unit.bloodGroup === group && r.unit.component === component.id).length;
      const minimum = minUnitsFor(group, component);
      return { group, component: component.id, available, minimum, low: available < minimum };
    }),
  );
  const onShelf = rows.filter((r) => ["quarantine", "available", "reserved"].includes(r.unit.unitStatus));
  return {
    stock,
    quarantine: rows.filter((r) => r.unit.unitStatus === "quarantine").sort(byExpiry),
    available: rows.filter((r) => r.unit.unitStatus === "available").sort(byExpiry),
    reserved: rows.filter((r) => r.unit.unitStatus === "reserved").sort(byExpiry),
    history: rows
      .filter((r) => (r.unit.unitStatus === "issued" || r.unit.unitStatus === "discarded") && now - Date.parse(r.unit.issue?.at ?? r.unit.discard?.at ?? r.unit.updatedAt) < 30 * DAY)
      .sort((a, b) => (b.unit.issue?.at ?? b.unit.discard?.at ?? "").localeCompare(a.unit.issue?.at ?? a.unit.discard?.at ?? "")),
    lowStock: stock.filter((s) => s.low),
    expiringSoon: onShelf.filter((r) => r.expiresSoon).length,
    expired: onShelf.filter((r) => r.expired).length,
  };
}

/** A patient who can be crossmatched: in a visit or admitted at the facility now. */
export interface BloodRecipient {
  patient: PatientBrief;
  encounter: Encounter;
  bloodGroup?: BloodGroup;
  where: string;
}

/**
 * Patients who may need blood: admitted, or in an open visit (emergency,
 * clinic, theatre) at this facility. The charge goes on that visit's bill.
 */
export function getBloodRecipients(facilityId: ID): BloodRecipient[] {
  const user = assertCan("blood-bank", "update");
  // Patient lists are private: only for facilities this person works at
  assertFacilityAccess(user, facilityId, "This facility");
  return activeOnly(listRecords("encounters"))
    .filter((e) => e.facilityId === facilityId && (e.hospitalisation ? !e.hospitalisation.dischargedAt : ["arrived", "triaged", "in-progress"].includes(e.encounterStatus)))
    .flatMap((encounter) => {
      const patient = findRecord("patients", encounter.patientId);
      if (!patient || patient.recordStatus !== "active") return [];
      const ward = encounter.hospitalisation ? findRecord("wards", encounter.hospitalisation.wardId)?.name : undefined;
      return [{ patient: patientBrief(patient, facilityId), encounter, bloodGroup: patient.bloodGroup, where: ward ?? "Outpatient visit" }];
    })
    .sort((a, b) => a.patient.name.localeCompare(b.patient.name));
}
