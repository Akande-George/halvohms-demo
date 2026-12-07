/**
 * Ready-to-show lists for the Appointments and Queue pages.
 *
 * The functions in appointments.ts and encounters.ts do the work (book,
 * check in, triage, refer). These add the names a screen needs (patient,
 * doctor, department, facility) so pages don't have to look them up.
 */
import type { Appointment, Encounter, FacilityScope, Gender, ID, Interpretation, Patient, ServiceRequest } from "@/lib/types";
import { ageInYears, lagosDate } from "@/lib/utils/time";
import { assertCan, requireFacility, resolveScope } from "./access";
import { getAppointments, getQueue } from "./appointments";
import { getIncomingReferrals } from "./encounters";
import { mrnAt, patientName } from "./patients";
import { activeOnly, findRecord, listRecords } from "./records";
import { staffName } from "./staff";
import { canAssignDoctor, deskLabel, postableDepartments } from "./front-desk-rules";

/** Short patient facts shown on every row and card. */
export interface PatientBrief {
  id: ID;
  name: string;
  age: number;
  gender: Gender;
  mrn?: string;
  hasAllergies: boolean;
}

export function patientBrief(patient: Patient, facilityId: ID): PatientBrief {
  return {
    id: patient.id,
    name: patientName(patient),
    age: ageInYears(patient.birthDate),
    gender: patient.gender,
    mrn: mrnAt(patient, facilityId),
    hasAllergies: patient.allergies.length > 0,
  };
}

/** Staff name, or "Doctor to be assigned" when no doctor is set yet (front desk never picks one). */
const nameOfStaff = (id?: ID) => {
  const p = id ? findRecord("practitioners", id) : undefined;
  return p ? staffName(p) : "Doctor to be assigned";
};
const nameOfDepartment = (id: ID) => findRecord("departments", id)?.name ?? "";
const nameOfFacility = (id: ID) => findRecord("facilities", id)?.name ?? "";

// ─── Appointment book ───────────────────────────────────────────────────

export interface AppointmentRow {
  appointment: Appointment;
  patient: PatientBrief;
  doctorName: string;
  departmentName: string;
  facilityName: string;
}

/** One day's appointments (Lagos date), earliest first. */
export function getAppointmentBook(filter: { date?: string; scope?: FacilityScope; practitionerId?: ID } = {}): AppointmentRow[] {
  return getAppointments({ date: filter.date ?? lagosDate(), scope: filter.scope, practitionerId: filter.practitionerId }).flatMap((appointment) => {
    const patient = findRecord("patients", appointment.patientId);
    if (!patient) return [];
    return [
      {
        appointment,
        patient: patientBrief(patient, appointment.facilityId),
        doctorName: nameOfStaff(appointment.practitionerId),
        departmentName: nameOfDepartment(appointment.departmentId),
        facilityName: nameOfFacility(appointment.facilityId),
      },
    ];
  });
}

// ─── Queue board ────────────────────────────────────────────────────────

/** The three stages of an outpatient visit shown on the board. */
export type QueueStage = "waiting" | "triaged" | "with-doctor";

export interface QueueCard {
  appointment: Appointment;
  encounter: Encounter;
  patient: PatientBrief;
  stage: QueueStage;
  waitingMinutes: number;
  doctorName: string;
  departmentName: string;
  /** Vital signs taken during this visit, with their flags */
  vitals: { label: string; value: string; flag?: Interpretation }[];
}

const SHORT_VITAL: Record<string, string> = {
  "8480-6": "BP sys",
  "8462-4": "BP dia",
  "8867-4": "Pulse",
  "8310-5": "Temp",
  "59408-5": "SpO₂",
  "9279-1": "Resp",
  "29463-7": "Weight",
};

/** UCUM units are exact but not friendly: "Cel" → "°C" */
const UNIT: Record<string, string> = { Cel: "°C", "mm[Hg]": "mmHg", "/min": "/min", "%": "%", kg: "kg" };

function stageOf(encounter: Encounter): QueueStage {
  if (encounter.encounterStatus === "in-progress") return "with-doctor";
  if (encounter.encounterStatus === "triaged") return "triaged";
  return "waiting";
}

/** Today's queue as board cards. Emergencies first, then queue number. */
export function getQueueBoard(filter: { scope?: FacilityScope; practitionerId?: ID } = {}): QueueCard[] {
  return getQueue(filter).map(({ appointment, encounter, patient, waitingMinutes }) => {
    const observations = activeOnly(listRecords("observations")).filter((o) => o.encounterId === encounter.id && o.category === "vital-signs");
    return {
      appointment,
      encounter,
      patient: patientBrief(patient, appointment.facilityId),
      stage: stageOf(encounter),
      waitingMinutes,
      doctorName: nameOfStaff(encounter.practitionerId),
      departmentName: nameOfDepartment(encounter.departmentId),
      vitals: observations
        .filter((o) => SHORT_VITAL[o.code.code] && o.valueQuantity)
        .map((o) => ({ label: SHORT_VITAL[o.code.code], value: `${o.valueQuantity!.value} ${UNIT[o.valueQuantity!.unit] ?? o.valueQuantity!.unit}`, flag: o.interpretation })),
    };
  });
}

// ─── Referrals waiting at this facility ─────────────────────────────────

export interface ReferralRow {
  referral: ServiceRequest;
  patient: PatientBrief;
  fromFacility: string;
  referredBy: string;
}

export function getReferralInbox(scope?: FacilityScope): ReferralRow[] {
  return getIncomingReferrals(scope).flatMap((referral) => {
    const patient = findRecord("patients", referral.patientId);
    if (!patient) return [];
    return [
      {
        referral,
        patient: patientBrief(patient, referral.targetFacilityId ?? referral.facilityId),
        fromFacility: nameOfFacility(referral.facilityId),
        referredBy: nameOfStaff(referral.requesterId),
      },
    ];
  });
}

// ─── Choices for the booking and walk-in forms ──────────────────────────

export interface BookingOptions {
  facilityId: ID;
  /** Empty for front desk: they post to a department and the nurses take it from there */
  doctors: { id: ID; name: string; title: string; departmentId?: ID }[];
  /** Departments this user may post to (only their own for a departmental front desk) */
  departments: { id: ID; name: string }[];
  /** False for front desk officers */
  canAssignDoctor: boolean;
  /** "Outpatient front desk" or "<Department> front desk"; null for other roles */
  deskLabel: string | null;
}

/** Doctors and clinical departments at one facility (the one being viewed by default). */
export function getBookingOptions(facilityId?: ID): BookingOptions {
  const user = assertCan("appointments", "view");
  const allowed = postableDepartments(user);
  const mayAssign = canAssignDoctor(user);
  const facility = requireFacility(facilityId);
  const doctors = activeOnly(listRecords("practitioners"))
    .filter((p) => (p.role === "doctor" || p.role === "specialist") && p.employmentStatus === "active" && p.facilityIds.includes(facility))
    .sort((a, b) => a.name.family.localeCompare(b.name.family))
    .map((p) => ({ id: p.id, name: staffName(p), title: p.title, departmentId: p.departmentId }));
  const departments = activeOnly(listRecords("departments"))
    .filter((d) => d.facilityId === facility && d.kind === "clinical")
    .filter((d) => allowed === "any" || allowed.includes(d.id))
    .map((d) => ({ id: d.id, name: d.name }));
  return { facilityId: facility, doctors: mayAssign ? doctors : [], departments, canAssignDoctor: mayAssign, deskLabel: deskLabel(user) };
}

/** Facilities a patient can be referred to from here (the rest of the group). */
export function getReferralTargets(fromFacilityId: ID): { id: ID; name: string }[] {
  resolveScope(); // must be signed in
  return activeOnly(listRecords("facilities"))
    .filter((f) => f.id !== fromFacilityId && f.active)
    .map((f) => ({ id: f.id, name: f.name }));
}
