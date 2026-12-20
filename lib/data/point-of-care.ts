/**
 * Point-of-care tests: quick tests a nurse or doctor does at the bedside,
 * in clinic or out in the community (malaria RDT, finger-prick glucose,
 * urine dipstick, pregnancy test, HIV rapid test).
 *
 * There is no sample to send and no lab sign-off: the person who does the
 * test records the result and it is final straight away. It still leaves the
 * same FHIR trail as a lab test (ServiceRequest, Observations,
 * DiagnosticReport), shows on the chart, and goes on the bill.
 */
import type { DiagnosticReport, ID, LabTest, Observation, ServiceRequest } from "@/lib/types";
import { labCoding } from "@/lib/codes/loinc";
import { nowIso } from "@/lib/utils/time";
import { assertCan } from "./access";
import { logAudit } from "./audit";
import { postCharge, priceFor } from "./billing";
import { loadEncounter } from "./encounters";
import { NotFoundError, RuleError } from "./errors";
import { allLabTests, findLabTest } from "./lab-catalogue";
import { assertResultValues, flagSummary, saveResultRecords, type ResultValues } from "./lab-results";
import { findRecord, insertRecord, updateRecord } from "./records";

/** Tests that can be done at the bedside, for the "Quick test" picker. */
export function getPointOfCareTests(): LabTest[] {
  return allLabTests().filter((t) => t.pointOfCare);
}

/**
 * Record a point-of-care test for a visit. Doctors and nurses (anyone who
 * takes vital signs) can do this.
 */
export function recordPointOfCareTest(encounterId: ID, testId: string, values: ResultValues, comment?: string): { request: ServiceRequest; observations: Observation[]; report: DiagnosticReport } {
  const user = assertCan("vitals", "create");
  const encounter = loadEncounter(encounterId);
  if (encounter.encounterStatus === "finished" || encounter.encounterStatus === "cancelled") throw new RuleError("This visit has ended. Open a new visit to record a test.");
  const test = findLabTest(testId);
  if (!test) throw new NotFoundError("Lab test", testId);
  if (!test.pointOfCare) throw new RuleError(`${test.shortName} is done in the lab. Order it from the consultation instead.`);
  if (findRecord("labTests", test.id)?.recordStatus === "archived") throw new RuleError(`${test.shortName} has been archived in the lab catalogue.`);
  assertResultValues(test, values);
  // Check the price before saving anything, so a refused test leaves no half-saved records
  if (!priceFor(encounter.facilityId, test.loinc)) throw new RuleError(`No price is set for ${test.shortName} at this facility. Ask the facility admin to add it to the price list.`);

  const at = nowIso();
  const request = insertRecord(
    "serviceRequests",
    {
      resourceType: "ServiceRequest",
      facilityId: encounter.facilityId,
      patientId: encounter.patientId,
      encounterId,
      category: "laboratory",
      code: labCoding(test),
      priority: "routine",
      // Done and signed by the same person, so it never waits in the lab
      stage: "authorised",
      requesterId: user.id,
      requestedAt: at,
      pointOfCare: true,
      specimen: { type: test.specimen, barcode: "Point of care", collectedAt: at, collectedBy: user.id },
    },
    user.id,
    "sr",
  );
  const saved = saveResultRecords(request, test, values, { status: "final", performerId: user.id, effectiveAt: at, comment });
  const { invoice } = postCharge(
    { patientId: encounter.patientId, facilityId: encounter.facilityId, encounterId, category: "laboratory", code: test.loinc, description: `${test.shortName} (point of care)`, sourceType: "ServiceRequest", sourceId: request.id },
    user.id,
  );
  const withInvoice = updateRecord("serviceRequests", request.id, { invoiceId: invoice.id }, user.id);
  logAudit({ action: "create", resourceType: "DiagnosticReport", resourceId: saved.report.id, patientId: encounter.patientId, facilityId: encounter.facilityId, summary: `Point-of-care ${test.shortName} recorded${flagSummary(saved.observations)}` });
  return { request: withInvoice, ...saved };
}
