/**
 * Ready-to-show data for the Wards pages: the bed map with who is in each
 * bed, and everything about one admitted patient (drug chart, nursing notes,
 * vital signs, discharge).
 *
 * The actions are in inpatient.ts (admit, move, discharge, notes, doses).
 */
import type { AllergyIntolerance, Bed, Condition, Encounter, ID, MedicationAdministration, MedicationRequest, NursingNote, Observation, Patient, Ward } from "@/lib/types";
import { can } from "@/lib/permissions";
import { richTextToPlain } from "@/lib/utils/rich-text";
import { formatDate } from "@/lib/utils/time";
import { assertCan, resolveScope } from "./access";
import { getEncounter } from "./encounters";
import { patientBrief, type PatientBrief } from "./front-office";
import { getWardMap } from "./inpatient";
import { activeOnly, findRecord, listRecords } from "./records";
import { requireUser } from "./session";
import { staffName } from "./staff";

const DAY = 86_400_000;
const nameOf = (id?: ID) => {
  const p = id ? findRecord("practitioners", id) : undefined;
  return p ? staffName(p) : "";
};

/** Day 1 is the day of admission. */
export function dayOfStay(admittedAt: string, until = Date.now()): number {
  return Math.max(1, Math.ceil((until - Date.parse(admittedAt)) / DAY));
}

export interface BedTile {
  bed: Bed;
  patient?: PatientBrief;
  encounterId?: ID;
  day?: number;
  reason?: string;
  /** Doses due within the next hour, or overdue */
  dosesDue: number;
}

export interface WardOverview {
  ward: Ward;
  departmentName: string;
  beds: BedTile[];
  occupied: number;
  available: number;
  cleaning: number;
}

/** Every ward in scope with its beds, who is in them and what is due. */
export function getWardOverview(scope?: string): WardOverview[] {
  const map = getWardMap(scope);
  const soon = Date.now() + 60 * 60_000;
  const due = activeOnly(listRecords("medicationAdministrations")).filter((m) => m.adminStatus === "due" && Date.parse(m.scheduledAt) <= soon);
  return map.map(({ ward, beds, occupied, available }) => ({
    ward,
    departmentName: findRecord("departments", ward.departmentId)?.name ?? "",
    occupied,
    available,
    cleaning: beds.filter((b) => b.bed.bedStatus === "cleaning").length,
    beds: beds.map(({ bed, patient, encounter }) => ({
      bed,
      patient: patient ? patientBrief(patient, bed.facilityId) : undefined,
      encounterId: encounter?.id,
      day: encounter?.hospitalisation ? dayOfStay(encounter.hospitalisation.admittedAt) : undefined,
      // Shown on a small bed tile, so plain text (no bold or lists)
      reason: encounter?.hospitalisation ? richTextToPlain(encounter.hospitalisation.admissionReason) : undefined,
      dosesDue: encounter ? due.filter((d) => d.encounterId === encounter.id).length : 0,
    })),
  }));
}

/** Free beds in scope (for admitting or moving), with their ward. */
export function getFreeBeds(scope?: string): { bed: Bed; ward: Ward }[] {
  assertCan("inpatient", "view");
  const ids = resolveScope(scope);
  const wards = activeOnly(listRecords("wards"));
  return activeOnly(listRecords("beds"))
    .filter((b) => ids.includes(b.facilityId) && (b.bedStatus === "available" || b.bedStatus === "reserved"))
    .map((bed) => ({ bed, ward: wards.find((w) => w.id === bed.wardId)! }))
    .filter((x) => x.ward)
    .sort((a, b) => a.ward.name.localeCompare(b.ward.name) || a.bed.label.localeCompare(b.bed.label, undefined, { numeric: true }));
}

export interface ChartDose {
  dose: MedicationAdministration;
  drug: string;
  instruction: string;
  givenBy?: string;
}

export interface InpatientView {
  encounter: Encounter;
  patient: PatientBrief;
  /** The full record, for ward rules (sex, age) when moving beds */
  patientRecord: Patient;
  allergies: AllergyIntolerance[];
  ward?: Ward;
  bed?: Bed;
  day: number;
  attending: string;
  admittedBy: string;
  discharged: boolean;
  diagnoses: Condition[];
  /** Active prescriptions in this stay, and whether they are on the drug chart yet */
  prescriptions: { request: MedicationRequest; onChart: boolean }[];
  doses: ChartDose[];
  notes: (NursingNote & { author: string })[];
  /** Latest reading of each vital sign */
  vitals: Observation[];
  /** A starting point for the discharge summary; the doctor edits it */
  summaryDraft: string;
  /** When this view was read (ms), so the screen can mark doses due or overdue */
  asOf: number;
  can: { notes: boolean; doses: boolean; schedule: boolean; vitals: boolean; move: boolean; discharge: boolean; wardRound: boolean; roundView: boolean };
}

/** Everything the ward team needs for one admitted (or discharged) patient. Opening it is audited. */
export function getInpatientView(encounterId: ID): InpatientView {
  assertCan("inpatient", "view");
  const user = requireUser();
  const encounter = getEncounter(encounterId); // facility check + audit entry
  const stay = encounter.hospitalisation;
  if (!stay) throw new Error("This visit is not an admission.");
  const patient = findRecord("patients", encounter.patientId)!;
  const discharged = !!stay.dischargedAt;
  const thisStay = <T extends { encounterId?: ID }>(rows: T[]) => rows.filter((r) => r.encounterId === encounterId);

  const diagnoses = can(user, "diagnoses", "view") ? thisStay(activeOnly(listRecords("conditions"))) : [];
  const requests = can(user, "prescriptions", "view") ? thisStay(activeOnly(listRecords("medicationRequests"))).filter((m) => m.requestStatus === "active") : [];
  const mar = can(user, "medication-administration", "view") ? thisStay(activeOnly(listRecords("medicationAdministrations"))) : [];
  const charted = new Set(mar.filter((d) => d.adminStatus === "due").map((d) => d.medicationRequestId));
  const vitals = can(user, "vitals", "view") ? thisStay(activeOnly(listRecords("observations"))).filter((o) => o.category === "vital-signs") : [];
  const latest = new Map<string, Observation>();
  for (const o of vitals.sort((a, b) => b.effectiveAt.localeCompare(a.effectiveAt))) if (!latest.has(o.code.code)) latest.set(o.code.code, o);
  const ward = findRecord("wards", stay.wardId);
  const open = !discharged;

  const summaryDraft = [
    `Admitted on ${formatDate(stay.admittedAt)} to ${ward?.name ?? "the ward"} with ${richTextToPlain(stay.admissionReason).replace(/\s+/g, " ").toLowerCase()}.`,
    diagnoses.length ? `Diagnoses: ${diagnoses.map((d) => `${d.code.display} (${d.code.code})`).join("; ")}.` : "Diagnoses: ",
    requests.length ? `Treatment: ${requests.map((r) => `${r.genericName} ${r.strength} ${r.frequency}`).join("; ")}.` : "Treatment: ",
    "Condition at discharge: ",
    "Medicines to take home: ",
    "Follow-up: review in the clinic in 2 weeks, or sooner if symptoms return.",
  ].join("\n");

  return {
    encounter,
    patient: patientBrief(patient, encounter.facilityId),
    patientRecord: patient,
    allergies: patient.allergies,
    ward,
    bed: findRecord("beds", stay.bedId),
    day: dayOfStay(stay.admittedAt, stay.dischargedAt ? Date.parse(stay.dischargedAt) : Date.now()),
    attending: nameOf(encounter.practitionerId),
    admittedBy: nameOf(stay.admittedBy),
    discharged,
    diagnoses,
    prescriptions: requests.map((request) => ({ request, onChart: charted.has(request.id) })),
    doses: mar
      .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))
      .map((dose) => {
        const rx = findRecord("medicationRequests", dose.medicationRequestId);
        return { dose, drug: rx ? `${rx.genericName} ${rx.strength}` : "", instruction: rx ? `${rx.dose} ${rx.route}` : "", givenBy: nameOf(dose.administeredBy) || undefined };
      }),
    notes: can(user, "nursing-notes", "view")
      ? thisStay(activeOnly(listRecords("nursingNotes")))
          .sort((a, b) => b.writtenAt.localeCompare(a.writtenAt))
          .map((n) => ({ ...n, author: nameOf(n.authorId) }))
      : [],
    vitals: [...latest.values()],
    summaryDraft,
    asOf: Date.now(),
    can: {
      notes: open && can(user, "nursing-notes", "create"),
      doses: open && can(user, "medication-administration", "update"),
      schedule: open && can(user, "medication-administration", "create"),
      vitals: open && can(user, "vitals", "create"),
      move: open && can(user, "inpatient", "update"),
      discharge: open && can(user, "inpatient", "update") && can(user, "clinical-notes", "update"),
      wardRound: open && can(user, "clinical-notes", "update"),
      // The ward round page itself, which needs clinical notes as well as inpatient access
      roundView: open && can(user, "clinical-notes", "view"),
    },
  };
}
