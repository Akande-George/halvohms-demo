/**
 * Ready-to-show rows for the Pharmacy page: who is waiting, what for,
 * whether there is stock, and what was handed over today.
 *
 * The actions themselves are in pharmacy.ts (dispense, holdPrescription,
 * resumePrescription, writeOffExpired).
 */
import type { AllergyIntolerance, FacilityScope, ID, MedicationDispense, MedicationRequest } from "@/lib/types";
import { findDrug } from "./catalogue";
import { lagosDate } from "@/lib/utils/time";
import { assertCan, resolveScope } from "./access";
import { patientBrief, type PatientBrief } from "./front-office";
import { patientName } from "./patients";
import { getPrescriptionQueue } from "./pharmacy";
import { activeOnly, findRecord, listRecords } from "./records";
import { staffName } from "./staff";

export interface PharmacyQueueItem {
  request: MedicationRequest;
  patient: PatientBrief;
  allergies: AllergyIntolerance[];
  prescriber: string;
  /** HMO or NHIA name, or undefined for cash patients */
  payerName?: string;
  waitingMinutes: number;
  remaining: number;
  inStock: number;
  /** The drug's ATC code, e.g. J01CA04 */
  atcCode: string;
  holdBy?: string;
}

export interface DispensedToday {
  dispense: MedicationDispense;
  patientName: string;
  drugName: string;
  batchNumber: string;
  pharmacist: string;
}

const nameOf = (id?: ID) => {
  const p = id ? findRecord("practitioners", id) : undefined;
  return p ? staffName(p) : "";
};

/** Prescriptions waiting (on-hold ones last), with patient, payer and stock. */
export function getPharmacyQueue(scope?: FacilityScope): PharmacyQueueItem[] {
  const now = Date.now();
  const coverages = activeOnly(listRecords("coverages")).filter((c) => c.coverageStatus === "active");
  return getPrescriptionQueue(scope)
    .map(({ request, remaining, inStock }) => {
      const patient = findRecord("patients", request.patientId)!;
      const coverage = coverages.find((c) => c.patientId === patient.id);
      return {
        request,
        patient: patientBrief(patient, request.facilityId),
        allergies: patient.allergies,
        prescriber: nameOf(request.requesterId),
        payerName: coverage ? findRecord("payers", coverage.payerId)?.name : undefined,
        waitingMinutes: Math.max(0, Math.round((now - Date.parse(request.authoredAt)) / 60_000)),
        remaining,
        inStock,
        atcCode: request.medication.code,
        holdBy: nameOf(request.hold?.by) || undefined,
      };
    })
    .sort((a, b) => Number(a.request.requestStatus === "on-hold") - Number(b.request.requestStatus === "on-hold"));
}

/** Everything handed over today, newest first. */
export function getDispensedToday(scope?: FacilityScope): DispensedToday[] {
  assertCan("dispensing", "view");
  const ids = resolveScope(scope);
  const today = lagosDate();
  return activeOnly(listRecords("medicationDispenses"))
    .filter((d) => ids.includes(d.facilityId) && lagosDate(d.handedOverAt) === today)
    .sort((a, b) => b.handedOverAt.localeCompare(a.handedOverAt))
    .map((d) => {
      const patient = findRecord("patients", d.patientId);
      const drug = findDrug(d.drugId);
      return {
        dispense: d,
        patientName: patient ? patientName(patient) : "",
        drugName: drug ? `${drug.genericName} ${drug.strength} ${drug.form}` : d.drugId,
        batchNumber: findRecord("stockBatches", d.batchId)?.batchNumber ?? "",
        pharmacist: nameOf(d.dispenserId),
      };
    });
}

/** One patient at the pharmacy counter, with every prescription they are waiting for. */
export interface PharmacyPatientGroup {
  /** Patient and facility together: the same person at two facilities is two counters */
  key: string;
  patient: PatientBrief;
  facilityId: ID;
  allergies: AllergyIntolerance[];
  payerName?: string;
  /** How long their oldest prescription has waited */
  waitingMinutes: number;
  items: PharmacyQueueItem[];
}

/** Put the queue together by patient: the patient who has waited longest first, patients with only on-hold items last. */
export function groupQueueByPatient(items: PharmacyQueueItem[]): PharmacyPatientGroup[] {
  const groups = new Map<string, PharmacyPatientGroup>();
  for (const item of items) {
    const key = `${item.patient.id}:${item.request.facilityId}`;
    const group = groups.get(key);
    if (group) {
      group.items.push(item);
      group.waitingMinutes = Math.max(group.waitingMinutes, item.waitingMinutes);
    } else {
      groups.set(key, { key, patient: item.patient, facilityId: item.request.facilityId, allergies: item.allergies, payerName: item.payerName, waitingMinutes: item.waitingMinutes, items: [item] });
    }
  }
  const allOnHold = (g: PharmacyPatientGroup) => g.items.every((i) => i.request.requestStatus === "on-hold");
  return [...groups.values()].sort((a, b) => Number(allOnHold(a)) - Number(allOnHold(b)) || b.waitingMinutes - a.waitingMinutes);
}

/** The pharmacy queue, one entry per patient. */
export function getPharmacyQueueByPatient(scope?: FacilityScope): PharmacyPatientGroup[] {
  return groupQueueByPatient(getPharmacyQueue(scope));
}
