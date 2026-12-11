/**
 * Patients and the master patient index (MPI).
 *
 * One person = one MPI id across the whole group. Each facility that sees
 * them gives them its own MRN. Registration checks the whole group for
 * likely duplicates (name, date of birth, phone) before creating anyone.
 */
import type { AllergyIntolerance, FacilityScope, Gender, ID, Patient } from "@/lib/types";
import { newId, pad } from "@/lib/utils/ids";
import { nowIso } from "@/lib/utils/time";
import { assertCan, assertPatientAccess, canAccessPatient, enrolleeIds, payerRestriction, requireFacility, resolveScope } from "./access";
import { logAudit } from "./audit";
import { postCharge } from "./billing";
import { NotFoundError, RuleError } from "./errors";
import { activeOnly, findRecord, insertRecord, listRecords, updateRecord } from "./records";
import { normaliseNigerianPhone, registerPatientSchema, type RegisterPatientInput } from "./schemas";
import { requireUser } from "./session";

/** "Fatimah Adebola Abubakar" */
export function patientName(p: Pick<Patient, "name">): string {
  return [p.name.given, p.name.middle, p.name.family].filter(Boolean).join(" ");
}

/** The patient's MRN at a facility, if they have one there. */
export function mrnAt(patient: Patient, facilityId: ID): string | undefined {
  return patient.mrns.find((m) => m.facilityId === facilityId)?.mrn;
}

// ─── Finding patients ───────────────────────────────────────────────────

export interface PatientSearch {
  scope?: FacilityScope;
  /** Name, MPI id, MRN, phone or NIN */
  search?: string;
  includeInactive?: boolean;
}

/**
 * Patients registered at the facilities in scope. HMO reps see only their
 * own enrollees. One audit entry is written per search.
 */
export function getPatients(filter: PatientSearch = {}): Patient[] {
  const user = assertCan("patients", "view");
  const ids = resolveScope(filter.scope);
  const payerId = payerRestriction(user);
  const enrollees = payerId ? enrolleeIds(payerId) : null;
  const q = filter.search?.trim().toLowerCase();
  const phoneQuery = q ? normaliseNigerianPhone(q) : null;

  const rows = listRecords("patients")
    .filter((p) => p.recordStatus === "active" || filter.includeInactive)
    .filter((p) => (enrollees ? enrollees.has(p.id) : p.mrns.some((m) => ids.includes(m.facilityId))))
    .filter((p) => {
      if (!q) return true;
      return (
        patientName(p).toLowerCase().includes(q) ||
        p.mpiId.toLowerCase().includes(q) ||
        p.mrns.some((m) => m.mrn.toLowerCase().includes(q)) ||
        p.nin === q ||
        (phoneQuery !== null && p.phone === phoneQuery)
      );
    })
    .sort((a, b) => a.name.family.localeCompare(b.name.family) || a.name.given.localeCompare(b.name.given));

  if (q) logAudit({ action: "list", resourceType: "Patient", summary: `Searched patients for "${filter.search}" (${rows.length} found)` });
  return rows;
}

/**
 * Open one patient's record. Enforces minimum access (facility or HMO
 * boundary, or break-glass) and writes an audit entry.
 */
export function getPatient(id: ID): Patient {
  const patient = findRecord("patients", id);
  if (!patient) throw new NotFoundError("Patient", id);
  assertPatientAccess(patient);
  logAudit({ action: "read", resourceType: "Patient", resourceId: id, patientId: id, summary: `Opened record of ${patientName(patient)}` });
  return patient;
}

/** Can the signed-in user open this patient? Use to decide whether to offer break-glass. */
export function canOpenPatient(id: ID): boolean {
  const patient = findRecord("patients", id);
  return patient ? canAccessPatient(requireUser(), patient) : false;
}

// ─── Duplicate check (MPI) ──────────────────────────────────────────────

export interface DuplicateMatch {
  patientId: ID;
  mpiId: string;
  name: string;
  birthDate: string;
  /** Last 4 digits only, so we don't reveal more than needed */
  phoneEnding: string;
  facilityIds: ID[];
  score: number;
  reasons: string[];
}

function sameName(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/** Very small "sounds alike" check: same first 4 letters (Ogunleye ~ Ogunleyi). */
function similarName(a: string, b: string): boolean {
  const x = a.trim().toLowerCase();
  const y = b.trim().toLowerCase();
  return x === y || (x.length >= 4 && y.length >= 4 && x.slice(0, 4) === y.slice(0, 4));
}

/**
 * Look across the whole group for people who may already be registered.
 * Score: phone match 3, same date of birth 2, same surname 2 (similar 1), same first name 1.
 * Anything scoring 4 or more is shown as a possible duplicate.
 */
export function findDuplicatePatients(input: { given: string; family: string; birthDate?: string; phone?: string }): DuplicateMatch[] {
  assertCan("patients", "create");
  const phone = input.phone ? normaliseNigerianPhone(input.phone) : null;
  const matches: DuplicateMatch[] = [];
  for (const p of activeOnly(listRecords("patients"))) {
    const reasons: string[] = [];
    let score = 0;
    if (phone && p.phone === phone) { score += 3; reasons.push("Same phone number"); }
    if (input.birthDate && p.birthDate === input.birthDate) { score += 2; reasons.push("Same date of birth"); }
    if (sameName(p.name.family, input.family)) { score += 2; reasons.push("Same surname"); }
    else if (similarName(p.name.family, input.family)) { score += 1; reasons.push("Similar surname"); }
    if (sameName(p.name.given, input.given)) { score += 1; reasons.push("Same first name"); }
    if (score >= 4) {
      matches.push({
        patientId: p.id,
        mpiId: p.mpiId,
        name: patientName(p),
        birthDate: p.birthDate,
        phoneEnding: p.phone.slice(-4),
        facilityIds: p.mrns.map((m) => m.facilityId),
        score,
        reasons,
      });
    }
  }
  return matches.sort((a, b) => b.score - a.score);
}

// ─── Registering and updating ───────────────────────────────────────────

function nextMpiId(): string {
  const highest = listRecords("patients").reduce((max, p) => Math.max(max, Number(p.mpiId.replace(/\D/g, "")) || 0), 100_000);
  // MPI ids start with the hospital's short code, e.g. "HLV-0100047"
  const code = listRecords("organisations")[0]?.code ?? "MPI";
  return `${code}-${pad(highest + 7, 7)}`;
}

function nextMrn(facilityId: ID): string {
  const facility = findRecord("facilities", facilityId)!;
  const prefix = facility.code.split("-").pop()!;
  const highest = listRecords("patients")
    .flatMap((p) => p.mrns)
    .filter((m) => m.facilityId === facilityId)
    .reduce((max, m) => Math.max(max, Number(m.mrn.replace(/\D/g, "")) || 0), 0);
  return `${prefix}-${pad(highest + 1, 6)}`;
}

/**
 * Register a new patient: new MPI id, an MRN at this facility, consent
 * records and a registration fee on an invoice. If likely duplicates exist
 * the caller must pass `duplicateOverrideReason`, which is logged.
 */
export function registerPatient(input: RegisterPatientInput, facilityId?: ID): Patient {
  const user = assertCan("patients", "create");
  const facility = requireFacility(facilityId);
  const data = registerPatientSchema.parse(input);

  const duplicates = findDuplicatePatients(data);
  if (duplicates.length > 0 && !data.duplicateOverrideReason) {
    throw new RuleError(`Possible duplicate: ${duplicates[0].name} (${duplicates[0].mpiId}). Open that record or give a reason to register anyway.`);
  }

  const at = nowIso();
  const patient = insertRecord(
    "patients",
    {
      resourceType: "Patient",
      facilityId: facility,
      mpiId: nextMpiId(),
      mrns: [{ facilityId: facility, mrn: nextMrn(facility), assignedAt: at }],
      name: { given: data.given, middle: data.middle || undefined, family: data.family },
      gender: data.gender,
      birthDate: data.birthDate,
      phone: data.phone,
      email: data.email || undefined,
      nin: data.nin || undefined,
      address: { line: data.addressLine, city: data.city, lga: data.lga, state: data.state, country: "NG" },
      maritalStatus: data.maritalStatus,
      occupation: data.occupation,
      bloodGroup: data.bloodGroup,
      genotype: data.genotype,
      allergies: [],
      nextOfKin: data.nextOfKinName ? { name: data.nextOfKinName, relationship: data.nextOfKinRelationship ?? "", phone: data.nextOfKinPhone || "" } : undefined,
      active: true,
    },
    user.id,
    "pat",
  );

  // Consent records (Nigeria Data Protection Act 2023)
  const consents: [boolean, Parameters<typeof addConsentRecord>[1]][] = [
    [true, "treatment"],
    [data.consentShareWithHmo, "share-with-hmo"],
    [data.consentShareAcrossFacilities, "share-across-facilities"],
    [data.consentSmsReminders, "sms-reminders"],
  ];
  for (const [given, purpose] of consents) if (given) addConsentRecord(patient.id, purpose, data.consentMethod, facility, user.id);

  postCharge({ patientId: patient.id, facilityId: facility, category: "registration", code: "REG-NEW", description: "New patient registration and card" }, user.id);

  logAudit({
    action: "create",
    resourceType: "Patient",
    resourceId: patient.id,
    patientId: patient.id,
    reason: data.duplicateOverrideReason,
    summary: duplicates.length > 0 ? `Registered ${patientName(patient)} despite ${duplicates.length} possible duplicate(s)` : `Registered ${patientName(patient)}`,
  });
  return patient;
}

/** No new visits, bookings or orders for someone whose death is recorded. */
export function assertAlive(patient: Pick<Patient, "deceased" | "name">): void {
  if (patient.deceased) throw new RuleError(`${patient.name.given} ${patient.name.family} has died. Their record is kept, but no new care can be booked.`);
}

/**
 * Register someone brought in by ambulance whose full details are not known
 * yet (for example an unconscious road accident victim). Uses what the crew
 * know: a name or "Unknown male", gender, rough age, the scene address and the
 * caller's phone. Front desk completes the record later. No registration fee
 * and no permission check: the handover was already checked.
 */
export function registerEmergencyPatient(
  input: { name?: string; gender: Gender; approxAge?: number; phone: string; address: string },
  facilityId: ID,
  actorId: ID,
): Patient {
  const at = nowIso();
  // "Musa Bello" → given Musa, family Bello. No name → "Unknown male"
  const parts = input.name?.trim().split(/\s+/).filter(Boolean) ?? [];
  const given = parts.length > 1 ? parts.slice(0, -1).join(" ") : (parts[0] ?? "Unknown");
  const family = parts.length > 1 ? parts[parts.length - 1] : input.gender === "female" ? "female" : input.gender === "male" ? "male" : "person";
  const age = input.approxAge ?? 35;
  const patient = insertRecord(
    "patients",
    {
      resourceType: "Patient",
      facilityId,
      mpiId: nextMpiId(),
      mrns: [{ facilityId, mrn: nextMrn(facilityId), assignedAt: at }],
      name: { given, family },
      gender: input.gender,
      // Only an estimate: 1 January of the likely birth year
      birthDate: `${new Date().getUTCFullYear() - age}-01-01`,
      phone: input.phone,
      address: { line: input.address, city: "", state: "", country: "NG" },
      maritalStatus: "unknown",
      allergies: [],
      active: true,
    },
    actorId,
    "pat",
  );
  logAudit({ action: "create", resourceType: "Patient", resourceId: patient.id, patientId: patient.id, facilityId, summary: `Registered ${patientName(patient)} on arrival by ambulance (details to be completed)` });
  return patient;
}

/**
 * Register a baby born here: own MPI id and MRN, linked to the mother, with
 * her phone and address. Named "Baby girl <surname>" until the naming
 * ceremony; front desk updates the name later. No registration fee.
 * No permission check: recording the delivery was already checked.
 */
export function registerNewborn(mother: Patient, baby: { gender: "male" | "female"; birthDate: string }, facilityId: ID, actorId: ID): Patient {
  const at = nowIso();
  const newborn = insertRecord(
    "patients",
    {
      resourceType: "Patient",
      facilityId,
      mpiId: nextMpiId(),
      mrns: [{ facilityId, mrn: nextMrn(facilityId), assignedAt: at }],
      name: { given: baby.gender === "female" ? "Baby girl" : "Baby boy", family: mother.name.family },
      gender: baby.gender,
      birthDate: baby.birthDate,
      phone: mother.phone,
      address: mother.address,
      maritalStatus: "single",
      allergies: [],
      nextOfKin: { name: patientName(mother), relationship: "Mother", phone: mother.phone },
      active: true,
      motherId: mother.id,
    },
    actorId,
    "pat",
  );
  // The mother consents for her baby: treatment, and the same sharing choices she made for herself
  addConsentRecord(newborn.id, "treatment", "verbal", facilityId, actorId);
  for (const c of listRecords("consents")) {
    if (c.patientId === mother.id && c.consentStatus === "active" && c.purpose !== "treatment" && c.purpose !== "research") addConsentRecord(newborn.id, c.purpose, "verbal", facilityId, actorId);
  }
  logAudit({ action: "create", resourceType: "Patient", resourceId: newborn.id, patientId: newborn.id, facilityId, summary: `Registered newborn ${patientName(newborn)}, child of ${patientName(mother)}` });
  return newborn;
}

/** Shared by registration and the privacy module. */
export function addConsentRecord(
  patientId: ID,
  purpose: "treatment" | "share-with-hmo" | "share-across-facilities" | "sms-reminders" | "research",
  method: "written" | "verbal" | "digital",
  facilityId: ID,
  actorId: ID,
): void {
  insertRecord("consents", { resourceType: "Consent", facilityId, patientId, purpose, consentStatus: "active", method, givenAt: nowIso() }, actorId, "cns");
}

/**
 * Give the patient an MRN at this facility if they don't have one yet.
 * Same person, same MPI id. No permission check: used by booking, walk-in
 * and referral, which check their own permissions.
 */
export function ensureMrnAt(patientId: ID, facilityId: ID, actorId: ID): Patient {
  const patient = findRecord("patients", patientId);
  if (!patient) throw new NotFoundError("Patient", patientId);
  if (mrnAt(patient, facilityId)) return patient;
  const updated = updateRecord("patients", patientId, { mrns: [...patient.mrns, { facilityId, mrn: nextMrn(facilityId), assignedAt: nowIso() }] }, actorId);
  logAudit({ action: "update", resourceType: "Patient", resourceId: patientId, patientId, facilityId, summary: `Added MRN ${mrnAt(updated, facilityId)} at this facility` });
  return updated;
}

/** An existing patient (found through the MPI) is registered at another facility. */
export function addPatientToFacility(patientId: ID, facilityId: ID): Patient {
  const user = assertCan("patients", "update");
  return ensureMrnAt(patientId, facilityId, user.id);
}

export function updatePatient(
  id: ID,
  patch: Partial<Pick<Patient, "phone" | "email" | "address" | "maritalStatus" | "occupation" | "nextOfKin" | "bloodGroup" | "genotype" | "nin">>,
): Patient {
  const user = assertCan("patients", "update");
  const patient = getPatient(id);
  if (patch.phone) {
    const phone = normaliseNigerianPhone(patch.phone);
    if (!phone) throw new RuleError("Enter a Nigerian mobile number, e.g. 0803 123 4567");
    patch = { ...patch, phone };
  }
  const updated = updateRecord("patients", id, patch, user.id);
  logAudit({ action: "update", resourceType: "Patient", resourceId: id, patientId: id, summary: `Updated ${Object.keys(patch).join(", ")} for ${patientName(patient)}` });
  return updated;
}

export function addAllergy(patientId: ID, allergy: Omit<AllergyIntolerance, "id" | "recordedAt">): Patient {
  const user = assertCan("patients", "update");
  const patient = getPatient(patientId);
  const entry: AllergyIntolerance = { ...allergy, id: newId("alg"), recordedAt: nowIso() };
  const updated = updateRecord("patients", patientId, { allergies: [...patient.allergies, entry] }, user.id);
  logAudit({ action: "update", resourceType: "AllergyIntolerance", resourceId: entry.id, patientId, summary: `Recorded allergy to ${allergy.substance}` });
  return updated;
}

/**
 * Mark a patient record as a duplicate of another after review.
 * The record is archived, never deleted, and points to the one we keep.
 */
export function mergePatientInto(duplicateId: ID, keepId: ID, reason: string): Patient {
  const user = assertCan("patients", "update");
  const duplicate = getPatient(duplicateId);
  const keep = getPatient(keepId);
  const extraMrns = duplicate.mrns.filter((m) => !mrnAt(keep, m.facilityId));
  updateRecord("patients", keepId, { mrns: [...keep.mrns, ...extraMrns] }, user.id);
  const archived = updateRecord("patients", duplicateId, { recordStatus: "archived", active: false, mergedIntoId: keepId }, user.id);
  logAudit({ action: "status-change", resourceType: "Patient", resourceId: duplicateId, patientId: duplicateId, reason, summary: `Merged duplicate record into ${keep.mpiId}` });
  return archived;
}

// ─── Short labels for lists ─────────────────────────────────────────────

export interface PatientLabel {
  id: ID;
  name: string;
  mpiId: string;
  /** MRN at the facility asked for (or the first one) */
  mrn?: string;
  gender: Patient["gender"];
  birthDate: string;
  /** False when the user may not see this patient: the name is hidden */
  visible: boolean;
}

/**
 * Just enough to show a patient in a work list (lab queue, claims, beds).
 * Not audited per row: opening the record with getPatient() is.
 */
export function getPatientLabel(patientId: ID, facilityId?: ID): PatientLabel {
  const patient = findRecord("patients", patientId);
  if (!patient) return { id: patientId, name: "Unknown patient", mpiId: "", gender: "unknown", birthDate: "", visible: false };
  const visible = canAccessPatient(requireUser(), patient);
  return {
    id: patient.id,
    name: visible ? patientName(patient) : "Restricted patient",
    mpiId: patient.mpiId,
    mrn: (facilityId ? mrnAt(patient, facilityId) : undefined) ?? patient.mrns[0]?.mrn,
    gender: patient.gender,
    birthDate: visible ? patient.birthDate : "",
    visible,
  };
}
