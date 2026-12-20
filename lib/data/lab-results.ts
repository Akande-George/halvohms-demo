/**
 * Turning typed-in results into FHIR records. Shared by the lab (results
 * entered after a sample is collected) and point-of-care tests (recorded at
 * the bedside). Each result field becomes one Observation; one
 * DiagnosticReport ties them together.
 */
import type { DiagnosticReport, ID, LabTest, LabTestField, Observation, ServiceRequest } from "@/lib/types";
import { fieldCoding, interpret, labCoding, resultFields } from "@/lib/codes/loinc";
import { RuleError } from "./errors";
import { insertRecord } from "./records";

/** Typed-in results, keyed by field code. A single-result test uses its own code. */
export type ResultValues = Record<string, number | string>;

/** Check one value against its field. Returns a message, or null if it is fine. */
export function checkResultValue(field: LabTestField, value: number | string | undefined): string | null {
  const text = String(value ?? "").trim();
  if (text === "") return `Enter ${field.name}.`;
  if (field.resultType === "numeric") {
    if (Number.isNaN(Number(text))) return `${field.name}: enter a number.`;
    if (Number(text) < 0) return `${field.name}: a result cannot be negative.`;
  }
  if (field.resultType === "coded" && !field.options?.includes(text)) return `${field.name}: choose one of ${field.options?.join(", ")}.`;
  return null;
}

/** Every field must have a valid value. Throws one message listing what is wrong. */
export function assertResultValues(test: LabTest, values: ResultValues): void {
  const problems = resultFields(test)
    .map((f) => checkResultValue(f, values[f.code]))
    .filter((m): m is string => !!m);
  if (problems.length === 1) throw new RuleError(problems[0]);
  if (problems.length > 1) throw new RuleError(`Some results need attention: ${problems.join(" ")}`);
}

/**
 * Save the observations and their report.
 * status "preliminary": waits for a lab scientist to sign off.
 * status "final": point-of-care, done and signed by the person who did the test.
 */
export function saveResultRecords(
  request: ServiceRequest,
  test: LabTest,
  values: ResultValues,
  options: { status: "preliminary" | "final"; performerId: ID; effectiveAt: string; comment?: string },
): { observations: Observation[]; report: DiagnosticReport } {
  const observations = resultFields(test).map((field) => {
    const raw = String(values[field.code]).trim();
    return insertRecord(
      "observations",
      {
        resourceType: "Observation",
        facilityId: request.facilityId,
        patientId: request.patientId,
        encounterId: request.encounterId,
        category: "laboratory",
        code: fieldCoding(field),
        valueQuantity: field.resultType === "numeric" ? { value: Number(raw), unit: field.unit ?? "" } : undefined,
        valueString: field.resultType === "coded" ? raw : undefined,
        referenceRange: field.referenceRange,
        interpretation: interpret(field, raw),
        observationStatus: options.status,
        effectiveAt: options.effectiveAt,
        performerId: options.performerId,
        serviceRequestId: request.id,
      },
      options.performerId,
      "obs",
    );
  });
  const report = insertRecord(
    "diagnosticReports",
    {
      resourceType: "DiagnosticReport",
      facilityId: request.facilityId,
      patientId: request.patientId,
      serviceRequestId: request.id,
      category: "laboratory",
      code: labCoding(test),
      reportStatus: options.status,
      resultObservationIds: observations.map((o) => o.id),
      conclusion: options.comment,
      performerId: options.performerId,
      // A point-of-care test is signed by the person who did it
      ...(options.status === "final" ? { authorisedBy: options.performerId, authorisedAt: options.effectiveAt } : {}),
    },
    options.performerId,
    "dr",
  );
  return { observations, report };
}

/** "flags: Potassium H" style summary for the audit log, or "" when all normal. */
export function flagSummary(observations: Observation[]): string {
  const flagged = observations.filter((o) => o.interpretation && o.interpretation !== "N");
  if (flagged.length === 0) return "";
  return ` (flags: ${flagged.map((o) => `${o.code.display} ${o.interpretation}`).join(", ")})`;
}
