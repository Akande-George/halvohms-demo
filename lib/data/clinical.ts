/**
 * Clinical findings: vital signs (LOINC Observations), diagnoses (ICD-10
 * Conditions) and documents.
 */
import type { Condition, DocumentReference, Encounter, ID, Observation } from "@/lib/types";
import { icd10 } from "./diagnosis-codes";
import { interpretVital, VITAL_SIGNS, type VitalSignKey } from "@/lib/codes/loinc";
import { lagosDate, nowIso } from "@/lib/utils/time";
import { assertCan } from "./access";
import { logAudit } from "./audit";
import { loadEncounter } from "./encounters";
import { NotFoundError, RuleError } from "./errors";
import { findRecord, insertRecord, updateRecord } from "./records";
import { vitalsSchema, type VitalsInput } from "./schemas";

/**
 * Save a set of vital signs as one Observation each, with abnormal flags.
 * Works out BMI when weight and height are both given.
 */
export function recordVitals(encounterId: ID, input: VitalsInput): Observation[] {
  const user = assertCan("vitals", "create");
  const encounter = loadEncounter(encounterId);
  const values: Partial<Record<VitalSignKey, number>> = { ...vitalsSchema.parse(input) };
  if (values.weight && values.height) {
    const metres = values.height / 100;
    values.bmi = Math.round((values.weight / (metres * metres)) * 10) / 10;
  }
  const saved = saveVitalSigns(encounter, values, user.id);
  const flagged = saved.filter((o) => o.interpretation && o.interpretation !== "N").length;
  logAudit({ action: "create", resourceType: "Observation", patientId: encounter.patientId, facilityId: encounter.facilityId, summary: `Recorded ${saved.length} vital signs${flagged ? ` (${flagged} abnormal)` : ""}` });
  return saved;
}

/**
 * Save vital signs as LOINC observations on a visit. No permission check:
 * the caller has already checked (for example an ambulance handover).
 */
export function saveVitalSigns(encounter: Pick<Encounter, "id" | "facilityId" | "patientId">, values: Partial<Record<VitalSignKey, number>>, actorId: ID, at = nowIso()): Observation[] {
  const user = { id: actorId };
  const encounterId = encounter.id;
  return (Object.keys(values) as VitalSignKey[])
    .filter((key) => values[key] !== undefined)
    .map((key) => {
      const def = VITAL_SIGNS[key];
      const value = values[key]!;
      return insertRecord(
        "observations",
        {
          resourceType: "Observation",
          facilityId: encounter.facilityId,
          patientId: encounter.patientId,
          encounterId,
          category: "vital-signs",
          code: { system: "LOINC", code: def.code, display: def.display },
          valueQuantity: { value, unit: def.unit },
          referenceRange: def.range,
          interpretation: interpretVital(key, value),
          observationStatus: "final",
          effectiveAt: at,
          performerId: user.id,
        },
        user.id,
        "obs",
      );
    });
}

/** Correct a mistaken entry: it stays in the record, marked "entered-in-error". */
export function markObservationInError(observationId: ID, reason: string): Observation {
  const user = assertCan("vitals", "update");
  const observation = findRecord("observations", observationId);
  if (!observation) throw new NotFoundError("Observation", observationId);
  const updated = updateRecord("observations", observationId, { recordStatus: "entered-in-error" }, user.id);
  logAudit({ action: "status-change", resourceType: "Observation", resourceId: observationId, patientId: observation.patientId, reason, summary: `Marked ${observation.code.display} as entered in error` });
  return updated;
}

/** Add an ICD-10 diagnosis to the encounter. */
export function addDiagnosis(
  encounterId: ID,
  icd10Code: string,
  options: { verification?: Condition["verificationStatus"]; note?: string; onsetDate?: string } = {},
): Condition {
  const user = assertCan("diagnoses", "create");
  const encounter = loadEncounter(encounterId);
  const code = icd10(icd10Code);
  const condition = insertRecord(
    "conditions",
    {
      resourceType: "Condition",
      facilityId: encounter.facilityId,
      patientId: encounter.patientId,
      encounterId,
      code,
      clinicalStatus: "active",
      verificationStatus: options.verification ?? "confirmed",
      onsetDate: options.onsetDate ?? lagosDate(),
      recorderId: user.id,
      note: options.note,
    },
    user.id,
    "cond",
  );
  logAudit({ action: "create", resourceType: "Condition", resourceId: condition.id, patientId: encounter.patientId, facilityId: encounter.facilityId, summary: `Diagnosis ${code.code} ${code.display}` });
  return condition;
}

export function updateCondition(conditionId: ID, patch: Partial<Pick<Condition, "clinicalStatus" | "verificationStatus" | "note">>): Condition {
  const user = assertCan("diagnoses", "update");
  const condition = findRecord("conditions", conditionId);
  if (!condition) throw new NotFoundError("Condition", conditionId);
  const updated = updateRecord("conditions", conditionId, patch, user.id);
  logAudit({ action: "update", resourceType: "Condition", resourceId: conditionId, patientId: condition.patientId, summary: `Updated diagnosis ${condition.code.code}` });
  return updated;
}

export function addDocument(patientId: ID, input: Pick<DocumentReference, "title" | "kind" | "body"> & { encounterId?: ID; facilityId: ID }): DocumentReference {
  const user = assertCan("clinical-notes", "create");
  if (!input.title.trim() || !input.body.trim()) throw new RuleError("A document needs a title and some text.");
  const doc = insertRecord("documents", { resourceType: "DocumentReference", patientId, ...input }, user.id, "doc");
  logAudit({ action: "create", resourceType: "DocumentReference", resourceId: doc.id, patientId, facilityId: input.facilityId, summary: `Added document: ${input.title}` });
  return doc;
}
