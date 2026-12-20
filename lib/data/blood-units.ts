/**
 * Blood bank actions, in the order a bag moves through the bank:
 * receive (quarantine) → screen (available, or discarded if reactive) →
 * crossmatch for a patient (reserved for 72 hours) → issue to the ward or
 * theatre (charged to the patient's visit). A unit can be discarded at any
 * point before issue, with a reason. Nothing is ever deleted.
 */
import { z } from "zod";
import type { BloodUnit, ID, ScreenResult } from "@/lib/types";
import { BLOOD_GROUPS, bloodComponent, isCompatible, withArticle } from "@/lib/codes/blood";
import { addDaysIso, nowIso } from "@/lib/utils/time";
import { assertCan, assertFacilityAccess, requireFacility } from "./access";
import { logAudit } from "./audit";
import { postCharge, priceFor } from "./billing";
import { NotFoundError, RuleError } from "./errors";
import { findRecord, insertRecord, listRecords, updateRecord } from "./records";
import { phoneSchema } from "./schemas";

const DAY = 86_400_000;
/** A crossmatch is valid for 72 hours, then the unit goes back on the shelf */
export const CROSSMATCH_HOURS = 72;

// ─── Forms ──────────────────────────────────────────────────────────────

const today = () => new Date().toISOString().slice(0, 10);

export const receiveBloodSchema = z
  .object({
    bloodGroup: z.enum(BLOOD_GROUPS as [string, ...string[]], { message: "Choose the blood group" }),
    component: z.enum(["whole-blood", "packed-red-cells", "platelets", "fresh-frozen-plasma", "cryoprecipitate"], { message: "Choose the component" }),
    collectedOn: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter the collection date")
      .refine((v) => v <= today(), "The collection date cannot be in the future"),
    volumeMl: z.coerce.number({ message: "Enter the volume" }).int("Whole millilitres").min(10, "At least 10 mL").max(600, "At most 600 mL"),
    source: z.enum(["donation", "supplier"]),
    donorName: z.string().trim().max(120).optional(),
    donorPhone: z.string().trim().optional(),
    donorKind: z.enum(["voluntary", "family-replacement"]).optional(),
    supplier: z.string().trim().max(120).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.source === "donation") {
      if (!v.donorName) ctx.addIssue({ code: "custom", path: ["donorName"], message: "Enter the donor's name" });
      if (!v.donorPhone || !phoneSchema.safeParse(v.donorPhone).success) ctx.addIssue({ code: "custom", path: ["donorPhone"], message: "Enter a Nigerian mobile number, e.g. 0803 123 4567" });
    } else if (!v.supplier) ctx.addIssue({ code: "custom", path: ["supplier"], message: "Enter where the blood came from" });
    // A bag already past its shelf life cannot be received
    const shelf = bloodComponent(v.component).shelfLifeDays;
    if (v.collectedOn && Date.parse(`${v.collectedOn}T12:00:00+01:00`) + shelf * DAY < Date.now()) ctx.addIssue({ code: "custom", path: ["collectedOn"], message: `This unit is past its ${shelf}-day shelf life` });
  });
export type ReceiveBloodInput = z.input<typeof receiveBloodSchema>;

const screen = z.enum(["non-reactive", "reactive"], { message: "Choose the result" });
export const bloodScreeningSchema = z.object({ hiv: screen, hbsag: screen, hcv: screen, syphilis: screen });
export type BloodScreeningInput = z.input<typeof bloodScreeningSchema>;

export const SCREEN_TESTS: { key: keyof BloodScreeningInput; label: string }[] = [
  { key: "hiv", label: "HIV 1 and 2" },
  { key: "hbsag", label: "Hepatitis B (HBsAg)" },
  { key: "hcv", label: "Hepatitis C" },
  { key: "syphilis", label: "Syphilis" },
];

// ─── Actions ────────────────────────────────────────────────────────────

function loadUnit(id: ID): BloodUnit {
  const unit = findRecord("bloodUnits", id);
  if (!unit || unit.recordStatus !== "active") throw new NotFoundError("Blood unit", id);
  return unit;
}

const isExpired = (unit: BloodUnit) => Date.parse(unit.expiresAt) <= Date.now();

/** Receive a unit from a donor or a supplier. It waits in quarantine until screened. */
export function receiveBloodUnit(input: ReceiveBloodInput): BloodUnit {
  const user = assertCan("blood-bank", "create");
  const facilityId = requireFacility();
  const data = receiveBloodSchema.parse(input);
  const component = bloodComponent(data.component as BloodUnit["component"]);
  const code = findRecord("facilities", facilityId)?.code.split("-").pop() ?? "FAC";
  const count = listRecords("bloodUnits").filter((u) => u.facilityId === facilityId).length;
  const collectedAt = new Date(`${data.collectedOn}T08:00:00+01:00`).toISOString();
  const unit = insertRecord(
    "bloodUnits",
    {
      resourceType: "BiologicallyDerivedProduct",
      facilityId,
      unitNumber: `BB-${code}-${String(count + 1).padStart(4, "0")}`,
      bloodGroup: data.bloodGroup as BloodUnit["bloodGroup"],
      component: component.id,
      volumeMl: data.volumeMl,
      collectedAt,
      expiresAt: addDaysIso(collectedAt, component.shelfLifeDays),
      source: data.source,
      donor: data.source === "donation" ? { name: data.donorName!, phone: phoneSchema.parse(data.donorPhone), kind: data.donorKind ?? "voluntary" } : undefined,
      supplier: data.source === "supplier" ? data.supplier : undefined,
      unitStatus: "quarantine",
    },
    user.id,
    "bld",
  );
  logAudit({ action: "create", resourceType: "BiologicallyDerivedProduct", resourceId: unit.id, facilityId, summary: `Received blood unit ${unit.unitNumber} (${unit.bloodGroup} ${component.name})` });
  return unit;
}

/** Record the infection screen. Any reactive result discards the unit; all clear puts it on the shelf. */
export function recordBloodScreening(id: ID, input: BloodScreeningInput): BloodUnit {
  const user = assertCan("blood-bank", "update");
  const unit = loadUnit(id);
  assertFacilityAccess(user, unit.facilityId, "This unit");
  if (unit.unitStatus !== "quarantine") throw new RuleError("This unit has already been screened.");
  const data = bloodScreeningSchema.parse(input);
  const at = nowIso();
  const reactive = SCREEN_TESTS.filter((t) => data[t.key] === "reactive").map((t) => t.label);
  const saved = updateRecord(
    "bloodUnits",
    id,
    {
      screening: { ...(data as Record<keyof BloodScreeningInput, ScreenResult>), at, by: user.id },
      unitStatus: reactive.length ? "discarded" : "available",
      discard: reactive.length ? { at, by: user.id, reason: `Reactive screen: ${reactive.join(", ")}` } : undefined,
    },
    user.id,
  );
  logAudit({ action: "update", resourceType: "BiologicallyDerivedProduct", resourceId: id, facilityId: unit.facilityId, summary: `Screened ${unit.unitNumber}: ${reactive.length ? `reactive (${reactive.join(", ")}), discarded` : "all non-reactive, available"}` });
  return saved;
}

/**
 * Crossmatch a unit for a patient in a visit or admission. The patient's
 * blood group must be known: if it is not on their record yet, the group
 * found by the lab is passed in and saved. Incompatible blood is refused.
 */
export function crossmatchBloodUnit(id: ID, encounterId: ID, patientGroup?: string): BloodUnit {
  const user = assertCan("blood-bank", "update");
  const unit = loadUnit(id);
  assertFacilityAccess(user, unit.facilityId, "This unit");
  if (unit.unitStatus !== "available") throw new RuleError("Only units on the shelf (screened, not reserved) can be crossmatched.");
  if (isExpired(unit)) throw new RuleError(`${unit.unitNumber} has expired. Discard it instead.`);
  const encounter = findRecord("encounters", encounterId);
  if (!encounter || encounter.facilityId !== unit.facilityId) throw new RuleError("Choose a patient at this facility.");
  const patient = findRecord("patients", encounter.patientId);
  if (!patient) throw new NotFoundError("Patient", encounter.patientId);
  const group = (patientGroup || patient.bloodGroup) as BloodUnit["bloodGroup"] | undefined;
  if (!group || !BLOOD_GROUPS.includes(group)) throw new RuleError("Enter the patient's blood group first.");
  if (patient.bloodGroup && patientGroup && patient.bloodGroup !== patientGroup) throw new RuleError(`The patient's record says ${patient.bloodGroup}, not ${patientGroup}. Repeat the grouping before you go on.`);
  if (!isCompatible(group, unit.bloodGroup, unit.component)) throw new RuleError(`${unit.bloodGroup} ${bloodComponent(unit.component).name.toLowerCase()} cannot be given to ${withArticle(group)} patient. Choose a compatible unit.`);
  const at = nowIso();
  if (!patient.bloodGroup) updateRecord("patients", patient.id, { bloodGroup: group }, user.id);
  const saved = updateRecord("bloodUnits", id, { unitStatus: "reserved", reservation: { patientId: patient.id, encounterId, at, by: user.id, expiresAt: addDaysIso(at, CROSSMATCH_HOURS / 24) } }, user.id);
  logAudit({ action: "update", resourceType: "BiologicallyDerivedProduct", resourceId: id, patientId: patient.id, facilityId: unit.facilityId, summary: `Crossmatched ${unit.unitNumber} (${unit.bloodGroup}) for a ${group} patient${patient.bloodGroup ? "" : "; blood group saved to the record"}` });
  return saved;
}

/** Put a reserved unit back on the shelf (crossmatch lapsed or blood no longer needed). */
export function releaseBloodReservation(id: ID): BloodUnit {
  const user = assertCan("blood-bank", "update");
  const unit = loadUnit(id);
  assertFacilityAccess(user, unit.facilityId, "This unit");
  if (unit.unitStatus !== "reserved") throw new RuleError("This unit is not reserved.");
  const saved = updateRecord("bloodUnits", id, { unitStatus: "available", reservation: undefined }, user.id);
  logAudit({ action: "update", resourceType: "BiologicallyDerivedProduct", resourceId: id, patientId: unit.reservation?.patientId, facilityId: unit.facilityId, summary: `Released the reservation on ${unit.unitNumber}; back on the shelf` });
  return saved;
}

/** Issue a crossmatched unit to the ward or theatre. The unit is charged to the patient's visit. */
export function issueBloodUnit(id: ID, collectedBy: string): BloodUnit {
  const user = assertCan("blood-bank", "approve");
  const unit = loadUnit(id);
  assertFacilityAccess(user, unit.facilityId, "This unit");
  const who = collectedBy.trim();
  if (who.length < 3) throw new RuleError("Enter who collected the blood (name and ward).");
  if (unit.unitStatus !== "reserved" || !unit.reservation) throw new RuleError("Crossmatch the unit for a patient before issuing it.");
  if (isExpired(unit)) throw new RuleError(`${unit.unitNumber} has expired. Discard it and crossmatch another unit.`);
  if (Date.parse(unit.reservation.expiresAt) <= Date.now()) throw new RuleError(`The crossmatch is over ${CROSSMATCH_HOURS} hours old. Release the unit and crossmatch again.`);
  const encounter = findRecord("encounters", unit.reservation.encounterId);
  if (!encounter || encounter.hospitalisation?.dischargedAt || encounter.encounterStatus === "finished" || encounter.encounterStatus === "cancelled") throw new RuleError("The patient's visit has ended. Release the unit.");
  const component = bloodComponent(unit.component);
  // Check the price before saving anything, so a refused issue leaves nothing half-saved
  if (!priceFor(unit.facilityId, component.chargeCode)) throw new RuleError(`No price is set for ${component.name.toLowerCase()} at this facility.`);
  const { invoice } = postCharge(
    { patientId: encounter.patientId, facilityId: unit.facilityId, encounterId: encounter.id, category: "blood", code: component.chargeCode, description: `${component.name}, ${unit.bloodGroup}, unit ${unit.unitNumber}`, sourceType: "BiologicallyDerivedProduct", sourceId: unit.id },
    user.id,
  );
  const saved = updateRecord("bloodUnits", id, { unitStatus: "issued", issue: { at: nowIso(), by: user.id, patientId: encounter.patientId, encounterId: encounter.id, collectedBy: who, invoiceId: invoice.id } }, user.id);
  logAudit({ action: "update", resourceType: "BiologicallyDerivedProduct", resourceId: id, patientId: encounter.patientId, facilityId: unit.facilityId, summary: `Issued ${unit.unitNumber} (${unit.bloodGroup} ${component.name}), collected by ${who}` });
  return saved;
}

/** Take a unit out of use: expired, damaged bag, reactive screen found later, cold chain broken. */
export function discardBloodUnit(id: ID, reason: string): BloodUnit {
  const user = assertCan("blood-bank", "update");
  const unit = loadUnit(id);
  assertFacilityAccess(user, unit.facilityId, "This unit");
  if (unit.unitStatus === "issued" || unit.unitStatus === "discarded") throw new RuleError(`This unit has already been ${unit.unitStatus}.`);
  const why = reason.trim();
  if (why.length < 5) throw new RuleError("Give the reason (at least 5 characters).");
  const saved = updateRecord("bloodUnits", id, { unitStatus: "discarded", discard: { at: nowIso(), by: user.id, reason: why } }, user.id);
  logAudit({ action: "update", resourceType: "BiologicallyDerivedProduct", resourceId: id, patientId: unit.reservation?.patientId, facilityId: unit.facilityId, summary: `Discarded ${unit.unitNumber}: ${why}` });
  return saved;
}
