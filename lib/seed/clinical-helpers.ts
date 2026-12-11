/**
 * Building blocks for clinical seed data. Each helper creates a record AND
 * its knock-on effects (an order adds an invoice line, a dispense takes
 * stock out of a batch), the same way the live data layer does.
 */
import { dosesPerDay } from "@/lib/utils/frequency";
import type {
  Appointment,
  Condition,
  MedicationAdministration,
  Encounter,
  EncounterClass,
  EncounterStatus,
  ID,
  ISODateTime,
  MedicationRequest,
  OrderStage,
  Practitioner,
  RequestPriority,
  RoleId,
  ServiceRequest,
  SoapNote,
} from "@/lib/types";
import { drugCoding, findDrug } from "@/lib/codes/atc";
import { icd10 } from "@/lib/codes/icd10";
import { findLabTest, interpret, interpretVital, labCoding, VITAL_SIGNS, type VitalSignKey } from "@/lib/codes/loinc";
import { findImagingTest, imagingCoding } from "@/lib/codes/procedures";
import { pad } from "@/lib/utils/ids";
import { addDaysIso, addMinutesIso } from "@/lib/utils/time";
import { nextId, nextNumber, stamp, type SeedContext } from "./context";
import { seedCharge } from "./charges";
import { dep, wardId } from "./organisation";

// ─── Lookups ────────────────────────────────────────────────────────────

/** Active staff with a role at a facility. */
export function staffList(ctx: SeedContext, facilityId: ID, role: RoleId): Practitioner[] {
  return ctx.db.practitioners.filter(
    (p) => p.role === role && p.facilityIds.includes(facilityId) && p.employmentStatus === "active",
  );
}

/** First active staff member with this role at the facility (falls back to any facility). */
export function staffFor(ctx: SeedContext, facilityId: ID, role: RoleId): Practitioner {
  return staffList(ctx, facilityId, role)[0] ?? ctx.db.practitioners.find((p) => p.role === role)!;
}

function facilityCode(ctx: SeedContext, facilityId: ID): string {
  return ctx.db.facilities.find((f) => f.id === facilityId)!.code;
}

// ─── Encounters ─────────────────────────────────────────────────────────

export interface EncounterInput {
  patientId: ID;
  facilityId: ID;
  practitionerId: ID;
  /** Department code, e.g. "gopd" */
  department: string;
  cls?: EncounterClass;
  status: EncounterStatus;
  start: ISODateTime;
  end?: ISODateTime;
  reason: string;
  soap?: SoapNote;
  appointmentId?: ID;
  /** Service fee code to charge, or null for none. Defaults to a GP consultation. */
  fee?: string | null;
}

export function addEncounter(ctx: SeedContext, input: EncounterInput): Encounter {
  const coverage = ctx.db.coverages.find((c) => c.patientId === input.patientId && c.coverageStatus === "active");
  const encounter: Encounter = {
    id: nextId(ctx, "enc"),
    resourceType: "Encounter",
    ...stamp(input.facilityId, input.start, input.practitionerId),
    patientId: input.patientId,
    practitionerId: input.practitionerId,
    departmentId: dep(input.facilityId, input.department),
    class: input.cls ?? "AMB",
    encounterStatus: input.status,
    periodStart: input.start,
    periodEnd: input.end,
    reason: input.reason,
    appointmentId: input.appointmentId,
    soap: input.soap,
    coverageId: coverage?.id,
  };
  ctx.db.encounters.push(encounter);

  const fee = input.fee === undefined ? "CONS-GP" : input.fee;
  if (fee && input.status !== "planned" && input.status !== "cancelled") {
    const name = ctx.db.priceList.find((p) => p.code === fee && p.facilityId === input.facilityId)?.name ?? fee;
    seedCharge(ctx, {
      patientId: input.patientId,
      encounterId: encounter.id,
      facilityId: input.facilityId,
      category: "consultation",
      code: fee,
      description: name,
      sourceType: "Encounter",
      sourceId: encounter.id,
      at: input.start,
      by: input.practitionerId,
    });
  }
  return encounter;
}

/** Update an encounter already in ctx.db. */
export function patchEncounter(ctx: SeedContext, encounterId: ID, patch: Partial<Encounter>): Encounter {
  const index = ctx.db.encounters.findIndex((e) => e.id === encounterId);
  ctx.db.encounters[index] = { ...ctx.db.encounters[index], ...patch };
  return ctx.db.encounters[index];
}

// ─── Vitals and diagnoses ───────────────────────────────────────────────

export function addVitals(
  ctx: SeedContext,
  encounter: Encounter,
  values: Partial<Record<VitalSignKey, number>>,
  at: ISODateTime,
  by: ID,
): void {
  // A nurse's check always includes breathing rate and oxygen level (SpO2). If a seed set
  // left them out, add likely readings (fixed, not random, so other demo data stays the same).
  const isNurseCheck = values.temperature !== undefined || values.heartRate !== undefined || values.systolic !== undefined;
  const unwell = (values.heartRate ?? 0) > 110 || (values.temperature ?? 0) >= 38;
  if (isNurseCheck && values.respiratoryRate === undefined) values = { ...values, respiratoryRate: unwell ? 22 : 16 };
  if (isNurseCheck && values.spo2 === undefined) values = { ...values, spo2: (values.heartRate ?? 0) > 110 ? 96 : 98 };
  for (const key of Object.keys(values) as VitalSignKey[]) {
    const value = values[key]!;
    const def = VITAL_SIGNS[key];
    ctx.db.observations.push({
      id: nextId(ctx, "obs"),
      resourceType: "Observation",
      ...stamp(encounter.facilityId, at, by),
      patientId: encounter.patientId,
      encounterId: encounter.id,
      category: "vital-signs",
      code: { system: "LOINC", code: def.code, display: def.display },
      valueQuantity: { value, unit: def.unit },
      referenceRange: def.range,
      interpretation: interpretVital(key, value),
      observationStatus: "final",
      effectiveAt: at,
      performerId: by,
    });
  }
}

export function addCondition(
  ctx: SeedContext,
  encounter: Encounter,
  code: string,
  options: { clinicalStatus?: Condition["clinicalStatus"]; verification?: Condition["verificationStatus"]; note?: string } = {},
): Condition {
  const condition: Condition = {
    id: nextId(ctx, "cond"),
    resourceType: "Condition",
    ...stamp(encounter.facilityId, encounter.periodStart, encounter.practitionerId ?? encounter.createdBy),
    patientId: encounter.patientId,
    encounterId: encounter.id,
    code: icd10(code),
    clinicalStatus: options.clinicalStatus ?? "active",
    verificationStatus: options.verification ?? "confirmed",
    onsetDate: encounter.periodStart.slice(0, 10),
    recorderId: encounter.practitionerId ?? encounter.createdBy,
    note: options.note,
  };
  ctx.db.conditions.push(condition);
  return condition;
}

// ─── Lab and imaging orders ─────────────────────────────────────────────

const STAGE_ORDER: OrderStage[] = ["ordered", "sample-collected", "in-progress", "resulted", "authorised"];
function reached(stage: OrderStage, target: OrderStage): boolean {
  return STAGE_ORDER.indexOf(stage) >= STAGE_ORDER.indexOf(target);
}

/** A lab result value: a number, a coded option, or a [min, max] range to pick from. */
export type LabValue = number | string | [number, number];

function resolveValue(ctx: SeedContext, loinc: string, value: LabValue | undefined): number | string {
  const test = findLabTest(loinc)!;
  if (Array.isArray(value)) {
    const [min, max] = value;
    return Math.round((min + ctx.rng.next() * (max - min)) * 10) / 10;
  }
  if (value !== undefined) return value;
  if (test.resultType === "coded") return test.normalOption ?? test.options![0];
  const low = test.referenceRange?.low ?? 0;
  const high = test.referenceRange?.high ?? low * 2 + 1;
  return Math.round((low + ctx.rng.next() * (high - low)) * 10) / 10;
}

export function addLabOrder(
  ctx: SeedContext,
  encounter: Encounter,
  loinc: string,
  options: { stage: OrderStage; at: ISODateTime; value?: LabValue; priority?: RequestPriority },
): ServiceRequest {
  const test = findLabTest(loinc)!;
  const labScientist = staffFor(ctx, encounter.facilityId, "lab-scientist");
  const requestId = nextId(ctx, "sr");
  const collectedAt = addMinutesIso(options.at, 20);
  const resultAt = addMinutesIso(options.at, Math.min(test.turnaroundHours, 3) * 60);

  const invoiceId = seedCharge(ctx, {
    patientId: encounter.patientId,
    encounterId: encounter.id,
    facilityId: encounter.facilityId,
    category: "laboratory",
    code: test.loinc,
    description: test.shortName,
    sourceType: "ServiceRequest",
    sourceId: requestId,
    at: options.at,
    by: encounter.practitionerId ?? encounter.createdBy,
  });

  const request: ServiceRequest = {
    id: requestId,
    resourceType: "ServiceRequest",
    ...stamp(encounter.facilityId, options.at, encounter.practitionerId ?? encounter.createdBy),
    patientId: encounter.patientId,
    encounterId: encounter.id,
    category: "laboratory",
    code: labCoding(test),
    priority: options.priority ?? "routine",
    stage: options.stage,
    requesterId: encounter.practitionerId ?? encounter.createdBy,
    requestedAt: options.at,
    invoiceId,
    specimen: reached(options.stage, "sample-collected")
      ? {
          type: test.specimen,
          barcode: `${facilityCode(ctx, encounter.facilityId).slice(4)}${pad(nextNumber(ctx, "barcode") + 40_000, 7)}`,
          collectedAt,
          collectedBy: labScientist.id,
        }
      : undefined,
  };
  ctx.db.serviceRequests.push(request);

  if (reached(options.stage, "resulted")) {
    const value = resolveValue(ctx, loinc, options.value);
    const authorised = options.stage === "authorised";
    const observationId = nextId(ctx, "obs");
    ctx.db.observations.push({
      id: observationId,
      resourceType: "Observation",
      ...stamp(encounter.facilityId, resultAt, labScientist.id),
      patientId: encounter.patientId,
      encounterId: encounter.id,
      category: "laboratory",
      code: labCoding(test),
      valueQuantity: test.resultType === "numeric" ? { value: Number(value), unit: test.unit! } : undefined,
      valueString: test.resultType === "coded" ? String(value) : undefined,
      referenceRange: test.referenceRange,
      interpretation: interpret(test, value),
      observationStatus: authorised ? "final" : "preliminary",
      effectiveAt: collectedAt,
      performerId: labScientist.id,
      serviceRequestId: requestId,
    });
    ctx.db.diagnosticReports.push({
      id: nextId(ctx, "dr"),
      resourceType: "DiagnosticReport",
      ...stamp(encounter.facilityId, resultAt, labScientist.id),
      patientId: encounter.patientId,
      serviceRequestId: requestId,
      category: "laboratory",
      code: labCoding(test),
      reportStatus: authorised ? "final" : "preliminary",
      resultObservationIds: [observationId],
      performerId: labScientist.id,
      authorisedBy: authorised ? labScientist.id : undefined,
      authorisedAt: authorised ? addMinutesIso(resultAt, 15) : undefined,
    });
  }
  return request;
}

export function addImagingOrder(
  ctx: SeedContext,
  encounter: Encounter,
  imagingId: ID,
  options: { stage: OrderStage; at: ISODateTime; conclusion?: string; priority?: RequestPriority },
): ServiceRequest {
  const test = findImagingTest(imagingId)!;
  const radiographer = staffFor(ctx, encounter.facilityId, "radiographer");
  const requestId = nextId(ctx, "sr");
  const reportAt = addMinutesIso(options.at, 90);
  const accessionNumber = `ACC${facilityCode(ctx, encounter.facilityId).slice(4)}${pad(nextNumber(ctx, "accession") + 2_000, 6)}`;
  const acquired = reached(options.stage, "resulted");
  // "2.25." OIDs are built from a UUID-style number, which anyone may use for DICOM UIDs
  const imaging = {
    modality: test.modality,
    accessionNumber,
    studyInstanceUid: acquired ? `2.25.${ctx.rng.int(100_000_000, 999_999_999)}${ctx.rng.int(100_000_000, 999_999_999)}` : undefined,
  };

  const invoiceId = seedCharge(ctx, {
    patientId: encounter.patientId,
    encounterId: encounter.id,
    facilityId: encounter.facilityId,
    category: "imaging",
    code: test.code,
    description: test.name,
    sourceType: "ServiceRequest",
    sourceId: requestId,
    at: options.at,
    by: encounter.practitionerId ?? encounter.createdBy,
  });

  ctx.db.serviceRequests.push({
    id: requestId,
    resourceType: "ServiceRequest",
    ...stamp(encounter.facilityId, options.at, encounter.practitionerId ?? encounter.createdBy),
    patientId: encounter.patientId,
    encounterId: encounter.id,
    category: "imaging",
    code: imagingCoding(test),
    priority: options.priority ?? "routine",
    stage: options.stage,
    requesterId: encounter.practitionerId ?? encounter.createdBy,
    requestedAt: options.at,
    imaging,
    invoiceId,
  });

  if (acquired) {
    const authorised = options.stage === "authorised";
    ctx.db.diagnosticReports.push({
      id: nextId(ctx, "dr"),
      resourceType: "DiagnosticReport",
      ...stamp(encounter.facilityId, reportAt, radiographer.id),
      patientId: encounter.patientId,
      serviceRequestId: requestId,
      category: "imaging",
      code: imagingCoding(test),
      reportStatus: authorised ? "final" : "preliminary",
      resultObservationIds: [],
      conclusion: options.conclusion,
      performerId: radiographer.id,
      authorisedBy: authorised ? radiographer.id : undefined,
      authorisedAt: authorised ? addMinutesIso(reportAt, 30) : undefined,
      imaging,
    });
  }
  return ctx.db.serviceRequests[ctx.db.serviceRequests.length - 1];
}

// ─── Prescriptions and dispensing ───────────────────────────────────────

export interface PrescriptionInput {
  quantity: number;
  dose?: string;
  frequency?: string;
  durationDays?: number;
  instructions?: string;
  /** Dispense straight away (past visits) or leave in the pharmacy queue */
  dispensed: boolean;
  /** Long-term medicines stay "active" after dispensing, so duplicate checks find them */
  longTerm?: boolean;
  at: ISODateTime;
}


/**
 * How many days a tablet or capsule course lasts: quantity ÷ doses a day.
 * Liquids, packs, creams and "as needed" medicines default to 5 days.
 */
function courseDays(form: string, frequency: string, quantity: number): number {
  const perDay = dosesPerDay(frequency);
  if ((form !== "tablet" && form !== "capsule") || !perDay) return 5;
  return Math.max(1, Math.round(quantity / perDay));
}
export function addPrescription(ctx: SeedContext, encounter: Encounter, drugId: ID, input: PrescriptionInput): MedicationRequest {
  const drug = findDrug(drugId);
  if (!drug) throw new Error(`Unknown drug ${drugId}`);
  const request: MedicationRequest = {
    id: nextId(ctx, "mr"),
    resourceType: "MedicationRequest",
    ...stamp(encounter.facilityId, input.at, encounter.practitionerId ?? encounter.createdBy),
    patientId: encounter.patientId,
    encounterId: encounter.id,
    drugId: drug.id,
    medication: drugCoding(drug),
    genericName: drug.genericName,
    strength: drug.strength,
    form: drug.form,
    route: drug.route,
    frequency: input.frequency ?? drug.defaultFrequency,
    dose: input.dose ?? `1 ${drug.form}`,
    durationDays: input.durationDays ?? courseDays(drug.form, input.frequency ?? drug.defaultFrequency, input.quantity),
    quantity: input.quantity,
    instructions: input.instructions,
    requestStatus: input.dispensed && !input.longTerm ? "completed" : "active",
    dispenseStatus: "pending",
    requesterId: encounter.practitionerId ?? encounter.createdBy,
    authoredAt: input.at,
  };
  ctx.db.medicationRequests.push(request);
  if (input.dispensed) dispenseFromStock(ctx, request, addMinutesIso(input.at, 40));
  return ctx.db.medicationRequests[ctx.db.medicationRequests.length - 1];
}

/** Dispense using the batch that expires first (FEFO), take the stock out and charge the patient. */
export function dispenseFromStock(ctx: SeedContext, request: MedicationRequest, at: ISODateTime): void {
  const pharmacist = staffFor(ctx, request.facilityId, "pharmacist");
  const today = at.slice(0, 10);
  const batch = ctx.db.stockBatches
    .filter((b) => b.facilityId === request.facilityId && b.itemId === request.drugId && b.quantity >= request.quantity)
    .filter((b) => !b.expiryDate || b.expiryDate > today)
    .sort((a, b) => (a.expiryDate ?? "").localeCompare(b.expiryDate ?? ""))[0];
  if (!batch) return; // Out of stock: leave it in the queue

  batch.quantity -= request.quantity;
  const dispenseId = nextId(ctx, "md");
  const drug = findDrug(request.drugId)!;
  const invoiceId = seedCharge(ctx, {
    patientId: request.patientId,
    encounterId: request.encounterId!,
    facilityId: request.facilityId,
    category: "drug",
    code: drug.id,
    description: `${drug.genericName} ${drug.strength} × ${request.quantity}`,
    quantity: request.quantity,
    sourceType: "MedicationDispense",
    sourceId: dispenseId,
    at,
    by: pharmacist.id,
  });
  ctx.db.medicationDispenses.push({
    id: dispenseId,
    resourceType: "MedicationDispense",
    ...stamp(request.facilityId, at, pharmacist.id),
    patientId: request.patientId,
    medicationRequestId: request.id,
    drugId: request.drugId,
    batchId: batch.id,
    quantity: request.quantity,
    dispenserId: pharmacist.id,
    handedOverAt: at,
    invoiceId,
  });
  ctx.db.stockMovements.push({
    id: nextId(ctx, "mov"),
    ...stamp(request.facilityId, at, pharmacist.id),
    itemType: "drug",
    itemId: request.drugId,
    batchId: batch.id,
    movementType: "dispense",
    quantity: -request.quantity,
    reference: request.id,
    at,
  });
  const index = ctx.db.medicationRequests.findIndex((m) => m.id === request.id);
  ctx.db.medicationRequests[index] = { ...ctx.db.medicationRequests[index], dispenseStatus: "dispensed" };
}

// ─── Appointments and the medication administration record ─────────────

export function addAppointment(
  ctx: SeedContext,
  input: {
    patientId: ID;
    facilityId: ID;
    practitionerId: ID;
    department: string;
    start: ISODateTime;
    minutes?: number;
    status: Appointment["appointmentStatus"];
    reason: string;
    queueNumber?: number;
    encounterId?: ID;
  },
): Appointment {
  const appointment: Appointment = {
    id: nextId(ctx, "apt"),
    resourceType: "Appointment",
    ...stamp(input.facilityId, addDaysIso(input.start, -3), "system"),
    patientId: input.patientId,
    practitionerId: input.practitionerId,
    departmentId: dep(input.facilityId, input.department),
    start: input.start,
    end: addMinutesIso(input.start, input.minutes ?? 15),
    appointmentStatus: input.status,
    reason: input.reason,
    queueNumber: input.queueNumber,
    encounterId: input.encounterId,
  };
  ctx.db.appointments.push(appointment);
  return appointment;
}

/** MAR rows for an inpatient prescription: [scheduled time, status] pairs. */
export function addMarEntries(
  ctx: SeedContext,
  encounter: Encounter,
  request: MedicationRequest,
  doses: [ISODateTime, MedicationAdministration["adminStatus"]][],
  nurseId: ID,
): void {
  for (const [scheduledAt, adminStatus] of doses) {
    const given = adminStatus === "given";
    ctx.db.medicationAdministrations.push({
      id: nextId(ctx, "mar"),
      resourceType: "MedicationAdministration",
      ...stamp(encounter.facilityId, scheduledAt, given ? nurseId : "system"),
      patientId: encounter.patientId,
      encounterId: encounter.id,
      medicationRequestId: request.id,
      scheduledAt,
      administeredAt: given ? addMinutesIso(scheduledAt, ctx.rng.int(0, 25)) : undefined,
      administeredBy: given ? nurseId : undefined,
      adminStatus,
      note: adminStatus === "refused" ? "Patient declined, says she feels nauseous. Doctor informed." : undefined,
    });
  }
}

// ─── Admissions ─────────────────────────────────────────────────────────

/** Put the patient in the first free bed on a ward and turn the encounter into an admission. */
export function admit(ctx: SeedContext, encounter: Encounter, wardCode: string, at: ISODateTime, reason: string): Encounter {
  const ward = wardId(encounter.facilityId, wardCode);
  const bed = ctx.db.beds.find((b) => b.wardId === ward && b.bedStatus === "available");
  if (!bed) throw new Error(`No free bed on ${ward}`);
  bed.bedStatus = "occupied";
  bed.patientId = encounter.patientId;
  bed.encounterId = encounter.id;
  return patchEncounter(ctx, encounter.id, {
    class: "IMP",
    encounterStatus: "in-progress",
    hospitalisation: { wardId: ward, bedId: bed.id, admittedAt: at, admittedBy: encounter.practitionerId ?? encounter.createdBy, admissionReason: reason },
  });
}

/** Charge one bed-day per day from admission. */
export function chargeBedDays(ctx: SeedContext, encounter: Encounter, days: number): void {
  const wardIdValue = encounter.hospitalisation!.wardId;
  const ward = ctx.db.wards.find((w) => w.id === wardIdValue)!;
  for (let day = 0; day < days; day++) {
    seedCharge(ctx, {
      patientId: encounter.patientId,
      encounterId: encounter.id,
      facilityId: encounter.facilityId,
      category: "bed",
      code: `BED-${ward.id}`,
      description: `${ward.name}, day ${day + 1}`,
      sourceType: "Bed",
      sourceId: encounter.hospitalisation!.bedId,
      at: addDaysIso(encounter.hospitalisation!.admittedAt, day),
      by: SYSTEM_BILLING,
    });
  }
}

const SYSTEM_BILLING = "system";

export function addNursingNote(
  ctx: SeedContext,
  encounter: Encounter,
  text: string,
  at: ISODateTime,
  shift: "morning" | "afternoon" | "night",
  by: ID,
): void {
  ctx.db.nursingNotes.push({
    id: nextId(ctx, "nn"),
    ...stamp(encounter.facilityId, at, by),
    patientId: encounter.patientId,
    encounterId: encounter.id,
    authorId: by,
    writtenAt: at,
    shift,
    text,
  });
}
