/**
 * Diagnosis codes: the built-in ICD-10 list plus diagnoses doctors have added
 * because they were missing. Search and look-ups here cover both lists, so a
 * diagnosis added once shows up for everyone afterwards.
 */
import type { AddedDiagnosisCode, Coding } from "@/lib/types";
import { ICD10_CODES, type Icd10Code } from "@/lib/codes/icd10";
import { assertCan, requireFacility } from "./access";
import { logAudit } from "./audit";
import { RuleError } from "./errors";
import { activeOnly, insertRecord, listRecords } from "./records";
import { diagnosisCodeSchema, type DiagnosisCodeInput } from "./schemas";

/** Every diagnosis that can be chosen: built-in first, then the ones added here. */
export function allDiagnosisCodes(): Icd10Code[] {
  const added = activeOnly(listRecords("addedDiagnosisCodes")).map((c) => ({ code: c.code, display: c.display, added: true }));
  return [...ICD10_CODES, ...added];
}

/** Turn a code like "I10" into a FHIR Coding. Throws if the code is on neither list. */
export function icd10(code: string): Coding {
  const found = allDiagnosisCodes().find((c) => c.code === code);
  if (!found) throw new RuleError(`Unknown ICD-10 code: ${code}`);
  return { system: "ICD-10", code: found.code, display: found.display };
}

/** Search both lists by code or words in the name. */
export function searchIcd10(query: string, limit = 10): Icd10Code[] {
  const q = query.trim().toLowerCase();
  const all = allDiagnosisCodes();
  if (!q) return all.slice(0, limit);
  return all.filter((c) => c.code.toLowerCase().startsWith(q) || c.display.toLowerCase().includes(q)).slice(0, limit);
}

/**
 * A doctor adds a diagnosis that was missing from the list. It needs its
 * ICD-10 code. Audited, and never deleted.
 */
export function addDiagnosisCode(input: DiagnosisCodeInput): AddedDiagnosisCode {
  const user = assertCan("diagnoses", "create");
  const data = diagnosisCodeSchema.parse(input);
  const all = allDiagnosisCodes();
  const sameCode = all.find((c) => c.code === data.code);
  if (sameCode) throw new RuleError(`${data.code} is already on the list as “${sameCode.display}”. Search for it instead.`);
  const sameName = all.find((c) => c.display.toLowerCase() === data.display.toLowerCase());
  if (sameName) throw new RuleError(`“${sameName.display}” is already on the list as ${sameName.code}.`);
  const facilityId = requireFacility();
  const created = insertRecord("addedDiagnosisCodes", { resourceType: "CodeSystemConcept", facilityId, code: data.code, display: data.display }, user.id, "dxc");
  logAudit({ action: "create", resourceType: "CodeSystemConcept", resourceId: created.id, facilityId, summary: `Added diagnosis ${data.code} ${data.display} to the list` });
  return created;
}
