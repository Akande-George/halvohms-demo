/**
 * The lab test catalogue: the built-in LOINC tests (lib/codes/loinc.ts) plus
 * tests the hospital adds itself. A test can have one result or several
 * fields (a panel such as a full blood count), and can be marked
 * point-of-care so nurses and doctors record it at the bedside.
 *
 * Pages and the rest of lib/data look tests up here (findLabTest), never in
 * the code list directly, so hospital-added tests work everywhere.
 */
import { z } from "zod";
import type { CatalogueLabTest, ID, LabTest, LabTestField, ResultDefinition } from "@/lib/types";
import { findLabTest as findBuiltInTest, LAB_TESTS } from "@/lib/codes/loinc";
import { nairaToKobo } from "@/lib/utils/money";
import { assertCan } from "./access";
import { logAudit } from "./audit";
import { NotFoundError, RuleError } from "./errors";
import { activeOnly, findRecord, insertRecord, listRecords, setRecordStatus, updateRecord } from "./records";

export { resultFields, fieldCoding, rangeLabel } from "@/lib/codes/loinc";

/**
 * Find a test by id or code: a hospital-added test first, then the built-in list.
 * Archived tests are still found, so old results keep their names.
 */
export function findLabTest(idOrCode: string): LabTest | undefined {
  return listRecords("labTests").find((t) => t.id === idOrCode || t.loinc === idOrCode) ?? findBuiltInTest(idOrCode);
}

/** Every test that can be ordered now: built-in ones, then active hospital-added ones. */
export function allLabTests(): LabTest[] {
  return [...LAB_TESTS, ...activeOnly(listRecords("labTests"))];
}

export interface LabCatalogueRow {
  test: LabTest;
  /** Added by this hospital (can be edited and archived) */
  custom: boolean;
  archived: boolean;
}

/** The catalogue screen: hospital-added tests first (newest first), then the built-in list. */
export function getLabCatalogue(): LabCatalogueRow[] {
  assertCan("lab-orders", "view");
  const added = listRecords("labTests")
    .filter((t) => t.recordStatus !== "entered-in-error")
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((test) => ({ test, custom: true, archived: test.recordStatus === "archived" }));
  return [...added, ...LAB_TESTS.map((test) => ({ test, custom: false, archived: false }))];
}

// ─── Adding and editing tests ───────────────────────────────────────────

const optionalNumber = z
  .union([z.number(), z.string()])
  .optional()
  .transform((v) => (v === undefined || v === "" ? undefined : Number(v)))
  .refine((v) => v === undefined || Number.isFinite(v), "Enter a number");

/** One result box, as typed on the form. Options are one per line or comma-separated. */
export const labFieldSchema = z
  .object({
    name: z.string().trim().min(1, "Name this result").max(60),
    resultType: z.enum(["numeric", "coded"]),
    unit: z.string().trim().max(20).optional(),
    low: optionalNumber,
    high: optionalNumber,
    criticalLow: optionalNumber,
    criticalHigh: optionalNumber,
    options: z.string().optional(),
    normalOption: z.string().trim().optional(),
  })
  .superRefine((f, ctx) => {
    if (f.resultType === "numeric" && f.low !== undefined && f.high !== undefined && f.low > f.high) ctx.addIssue({ code: "custom", path: ["high"], message: "The top of the normal range must be above the bottom" });
    if (f.resultType === "coded") {
      const options = splitOptions(f.options);
      if (options.length < 2) ctx.addIssue({ code: "custom", path: ["options"], message: "Give at least two answers, for example Negative, Positive" });
      if (f.normalOption && !options.includes(f.normalOption)) ctx.addIssue({ code: "custom", path: ["normalOption"], message: "The normal answer must be one of the answers" });
    }
  });

export const labTestSchema = z.object({
  shortName: z.string().trim().min(2, "Give the test a name").max(60),
  /** Full name, e.g. the LOINC long name. Defaults to the short name. */
  name: z.string().trim().max(160).optional(),
  /** LOINC code if the hospital knows it; otherwise a local code is made */
  loinc: z
    .string()
    .trim()
    .regex(/^(\d{1,7}-\d)?$/, "A LOINC code looks like 718-7")
    .optional(),
  specimen: z.enum(["blood", "serum", "plasma", "urine", "stool", "sputum", "swab"]),
  priceNaira: z.coerce.number({ message: "Enter a price" }).min(0, "The price cannot be negative").max(10_000_000),
  turnaroundHours: z.coerce.number({ message: "Enter the hours" }).int("Whole hours").min(0).max(24 * 30),
  pointOfCare: z.boolean(),
  fields: z.array(labFieldSchema).min(1, "Add at least one result").max(30, "At most 30 results in one test"),
});

export type LabTestInput = z.input<typeof labTestSchema>;
export type LabFieldInput = z.input<typeof labFieldSchema>;

function splitOptions(text: string | undefined): string[] {
  return [...new Set((text ?? "").split(/[\n,]/).map((o) => o.trim()).filter(Boolean))];
}

function toResultDefinition(f: z.output<typeof labFieldSchema>): ResultDefinition {
  if (f.resultType === "coded") return { resultType: "coded", options: splitOptions(f.options), normalOption: f.normalOption || undefined };
  const range = f.low !== undefined || f.high !== undefined ? { low: f.low, high: f.high } : undefined;
  return { resultType: "numeric", unit: f.unit || undefined, referenceRange: range, criticalLow: f.criticalLow, criticalHigh: f.criticalHigh };
}

/** The stored shape of a test from the form: one result is kept on the test itself, several as fields. */
function testFields(input: LabTestInput, code: string, codeSystem: "LOINC" | "LOCAL") {
  const parsed = labTestSchema.parse(input);
  const names = parsed.fields.map((f) => f.name.toLowerCase());
  if (new Set(names).size !== names.length) throw new RuleError("Two results in this test have the same name.");
  const single = parsed.fields.length === 1;
  const fields: LabTestField[] | undefined = single ? undefined : parsed.fields.map((f, i) => ({ code: `${code}.${i + 1}`, codeSystem: "LOCAL", name: f.name, ...toResultDefinition(f) }));
  return {
    loinc: code,
    codeSystem,
    shortName: parsed.shortName,
    name: parsed.name || parsed.shortName,
    specimen: parsed.specimen,
    priceKobo: nairaToKobo(parsed.priceNaira),
    turnaroundHours: parsed.turnaroundHours,
    pointOfCare: parsed.pointOfCare || undefined,
    ...(single ? toResultDefinition(parsed.fields[0]) : { resultType: "numeric" as const, fields }),
  };
}

function assertNewTest(shortName: string, code: string | undefined, exceptId?: ID) {
  const clash = allLabTests().find((t) => t.id !== exceptId && (t.shortName.toLowerCase() === shortName.trim().toLowerCase() || (!!code && t.loinc === code)));
  if (clash) throw new RuleError(`${clash.shortName} (${clash.loinc}) is already in the catalogue.`);
}

/**
 * Add a test to the catalogue. It can be ordered straight away and gets a
 * price on every facility's price list.
 */
export function createLabTest(input: LabTestInput): CatalogueLabTest {
  const user = assertCan("lab-results", "approve");
  const loinc = input.loinc?.trim();
  assertNewTest(input.shortName, loinc);
  // Without a LOINC code the test gets a local code, e.g. LOC-0001
  const code = loinc || `LOC-${String(listRecords("labTests").length + 1).padStart(4, "0")}`;
  const fields = testFields(input, code, loinc ? "LOINC" : "LOCAL");
  const test = insertRecord("labTests", { resourceType: "ActivityDefinition", facilityId: null, ...fields }, user.id, "labtest");
  for (const facility of activeOnly(listRecords("facilities"))) {
    insertRecord("priceList", { facilityId: facility.id, code: test.loinc, name: test.shortName, category: "laboratory", priceKobo: test.priceKobo }, user.id, "price");
  }
  logAudit({ action: "create", resourceType: "ActivityDefinition", resourceId: test.id, facilityId: null, summary: `Added the lab test ${test.shortName} (${test.loinc})${test.fields ? ` with ${test.fields.length} results` : ""}${test.pointOfCare ? ", point of care" : ""}` });
  return test;
}

/** Change a hospital-added test. Built-in tests cannot be changed here. The code stays the same. */
export function updateLabTest(id: ID, input: LabTestInput): CatalogueLabTest {
  const user = assertCan("lab-results", "approve");
  const test = findRecord("labTests", id);
  if (!test) throw new NotFoundError("Lab test", id);
  assertNewTest(input.shortName, undefined, id);
  const fields = testFields(input, test.loinc, test.codeSystem ?? "LOCAL");
  // Clear the old single-result details when it becomes a panel, and the reverse
  const saved = updateRecord("labTests", id, { unit: undefined, referenceRange: undefined, criticalLow: undefined, criticalHigh: undefined, options: undefined, normalOption: undefined, fields: undefined, ...fields }, user.id);
  logAudit({ action: "update", resourceType: "ActivityDefinition", resourceId: id, facilityId: null, summary: `Edited the lab test ${saved.shortName}` });
  return saved;
}

/** Archive a hospital-added test (no new orders; old results keep its name) or bring it back. */
export function setLabTestArchived(id: ID, archived: boolean): CatalogueLabTest {
  const user = assertCan("lab-results", "approve");
  const test = findRecord("labTests", id);
  if (!test) throw new NotFoundError("Lab test", id);
  const saved = setRecordStatus("labTests", id, archived ? "archived" : "active", user.id);
  logAudit({ action: "update", resourceType: "ActivityDefinition", resourceId: id, facilityId: null, summary: `${archived ? "Archived" : "Restored"} the lab test ${test.shortName}` });
  return saved;
}

/** The form's starting values for editing a test. */
export function labTestToInput(test: LabTest): LabTestInput {
  const fields = test.fields ?? [{ ...test, code: test.loinc, codeSystem: test.codeSystem ?? "LOINC", name: test.shortName }];
  return {
    shortName: test.shortName,
    name: test.name === test.shortName ? "" : test.name,
    loinc: test.codeSystem === "LOCAL" ? "" : test.loinc,
    specimen: test.specimen,
    priceNaira: test.priceKobo / 100,
    turnaroundHours: test.turnaroundHours,
    pointOfCare: !!test.pointOfCare,
    fields: fields.map((f) => ({
      name: f.name,
      resultType: f.resultType,
      unit: f.unit ?? "",
      low: f.referenceRange?.low ?? "",
      high: f.referenceRange?.high ?? "",
      criticalLow: f.criticalLow ?? "",
      criticalHigh: f.criticalHigh ?? "",
      options: f.options?.join(", ") ?? "",
      normalOption: f.normalOption ?? "",
    })),
  };
}
