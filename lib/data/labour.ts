/**
 * Labour and delivery: admit a woman in labour, chart the partograph, and
 * record the birth. Recording the birth:
 *  - closes the pregnancy;
 *  - registers each live baby as a patient (own MPI id and MRN, linked to
 *    the mother), so the baby's birth vaccines show as due;
 *  - puts the delivery fee on the mother's bill (a caesarean section is
 *    billed through theatre instead).
 */
import type { ID, LabourRecord, Patient } from "@/lib/types";
import { findProcedure } from "@/lib/codes/procedures";
import { lagosDate, nowIso } from "@/lib/utils/time";
import { ACTIVE_PHASE_CM, isPostpartumHaemorrhage } from "@/lib/utils/pregnancy";
import { assertCan, assertPatientAccess, requireFacility } from "./access";
import { logAudit } from "./audit";
import { postCharge } from "./billing";
import { NotFoundError, RuleError } from "./errors";
import { deliverySchema, partographSchema, type DeliveryInput, type PartographInput } from "./maternity-schemas";
import { patientName, registerNewborn } from "./patients";
import { findRecord, insertRecord, updateRecord } from "./records";

function loadLabour(labourId: ID): { labour: LabourRecord; mother: Patient } {
  const labour = findRecord("labourRecords", labourId);
  if (!labour || labour.recordStatus !== "active") throw new NotFoundError("Labour record", labourId);
  const mother = findRecord("patients", labour.patientId)!;
  assertPatientAccess(mother);
  return { labour, mother };
}

/** Check the numbers make sense together, beyond the zod field limits. */
function checkEntry(data: ReturnType<typeof partographSchema.parse>): void {
  if ((data.systolic === undefined) !== (data.diastolic === undefined)) throw new RuleError("Enter both blood pressure numbers, or neither.");
  if (data.systolic !== undefined && data.diastolic !== undefined && data.diastolic >= data.systolic) throw new RuleError("The diastolic pressure must be lower than the systolic.");
}

/** Admit her to the labour ward with the first examination. */
export function startLabour(pregnancyId: ID, input: PartographInput): LabourRecord {
  const user = assertCan("maternity", "create");
  // Partograph checks include the mother's pulse and blood pressure: doctors and nurses only
  assertCan("vitals", "create");
  const pregnancy = findRecord("pregnancies", pregnancyId);
  if (!pregnancy) throw new NotFoundError("Pregnancy", pregnancyId);
  assertPatientAccess(findRecord("patients", pregnancy.patientId)!);
  if (pregnancy.episodeStatus !== "active") throw new RuleError("This pregnancy is not in antenatal care, so labour cannot start here.");
  const facilityId = requireFacility();
  const data = partographSchema.parse(input);
  checkEntry(data);
  const at = nowIso();
  const labour = insertRecord(
    "labourRecords",
    {
      resourceType: "LabourRecord",
      facilityId,
      patientId: pregnancy.patientId,
      pregnancyId,
      admittedAt: at,
      activePhaseAt: data.dilatationCm >= ACTIVE_PHASE_CM ? at : undefined,
      entries: [{ ...data, at, recordedBy: user.id }],
      labourStatus: "in-labour",
    },
    user.id,
    "lbr",
  );
  updateRecord("pregnancies", pregnancyId, { episodeStatus: "in-labour", labourRecordId: labour.id }, user.id);
  logAudit({ action: "create", resourceType: "LabourRecord", resourceId: labour.id, patientId: pregnancy.patientId, facilityId, summary: `Admitted in labour, cervix ${data.dilatationCm} cm` });
  return labour;
}

/** Add a partograph check. The cervix cannot be recorded as closing again. */
export function addPartographEntry(labourId: ID, input: PartographInput): LabourRecord {
  const user = assertCan("maternity", "update");
  assertCan("vitals", "create");
  const { labour } = loadLabour(labourId);
  if (labour.labourStatus !== "in-labour") throw new RuleError("The baby has been delivered. The partograph is closed.");
  const data = partographSchema.parse(input);
  checkEntry(data);
  const last = labour.entries.at(-1);
  if (last && data.dilatationCm < last.dilatationCm) throw new RuleError(`The cervix was ${last.dilatationCm} cm at the last check. Recheck: it does not close during labour.`);
  const at = nowIso();
  const updated = updateRecord(
    "labourRecords",
    labourId,
    {
      entries: [...labour.entries, { ...data, at, recordedBy: user.id }],
      // The alert line starts when she first reaches 4 cm
      activePhaseAt: labour.activePhaseAt ?? (data.dilatationCm >= ACTIVE_PHASE_CM ? at : undefined),
    },
    user.id,
  );
  logAudit({ action: "update", resourceType: "LabourRecord", resourceId: labourId, patientId: labour.patientId, facilityId: labour.facilityId, summary: `Partograph: cervix ${data.dilatationCm} cm, fetal heart ${data.fetalHeartRate}` });
  return updated;
}

export const DELIVERY_MODE_LABEL: Record<NonNullable<LabourRecord["delivery"]>["mode"], string> = {
  "spontaneous-vaginal": "Spontaneous vaginal delivery",
  "assisted-vaginal": "Assisted vaginal delivery (vacuum or forceps)",
  caesarean: "Caesarean section",
};

export interface DeliveryResult {
  labour: LabourRecord;
  babies: Patient[];
  /** Postpartum haemorrhage by blood loss */
  haemorrhage: boolean;
}

/** Record the birth. All live babies are registered as patients in the same step. */
export function recordDelivery(labourId: ID, input: DeliveryInput): DeliveryResult {
  const user = assertCan("maternity", "update");
  const { labour, mother } = loadLabour(labourId);
  if (labour.labourStatus !== "in-labour") throw new RuleError("This delivery has already been recorded.");
  const data = deliverySchema.parse(input);
  const caesarean = data.mode === "caesarean";
  if (caesarean && data.perineum !== "not-applicable") throw new RuleError("For a caesarean section, choose \"Not applicable\" for the perineum.");
  if (!caesarean && data.perineum === "not-applicable") throw new RuleError("Record the state of the perineum after a vaginal birth.");
  if (data.babies.some((b) => b.outcome === "stillbirth" && (b.apgar1 > 0 || b.apgar5 > 0))) throw new RuleError("A stillborn baby has Apgar scores of 0.");
  const pregnancy = findRecord("pregnancies", labour.pregnancyId)!;
  // Twins not known before the birth: note it in her history
  if (data.babies.length > 1 && !pregnancy.history.multiplePregnancy) {
    updateRecord("pregnancies", pregnancy.id, { history: { ...pregnancy.history, multiplePregnancy: true } }, user.id);
  }
  const at = nowIso();
  const birthDate = lagosDate(at);

  const babies: Patient[] = [];
  const outcomes = data.babies.map((b) => {
    if (b.outcome !== "live-birth") return { ...b };
    const baby = registerNewborn(mother, { gender: b.sex, birthDate }, labour.facilityId, user.id);
    babies.push(baby);
    return { ...b, patientId: baby.id };
  });

  const updated = updateRecord(
    "labourRecords",
    labourId,
    { labourStatus: "delivered", delivery: { at, mode: data.mode, bloodLossMl: data.bloodLossMl, perineum: data.perineum, babies: outcomes, deliveredBy: user.id, note: data.note || undefined } },
    user.id,
  );
  updateRecord("pregnancies", pregnancy.id, { episodeStatus: "delivered" }, user.id);

  // The delivery fee goes on the mother's bill; a caesarean section is charged by theatre
  if (!caesarean) {
    const svd = findProcedure("proc-svd")!;
    postCharge({ patientId: mother.id, facilityId: labour.facilityId, category: "procedure", code: svd.code, description: DELIVERY_MODE_LABEL[data.mode], sourceType: "LabourRecord", sourceId: labourId }, user.id);
  }

  const haemorrhage = isPostpartumHaemorrhage(data.bloodLossMl, caesarean);
  const born = outcomes.map((b) => `${b.sex === "female" ? "girl" : "boy"} ${(b.weightGrams / 1000).toFixed(1)} kg${b.outcome === "stillbirth" ? " (stillbirth)" : ""}`).join(", ");
  logAudit({ action: "update", resourceType: "LabourRecord", resourceId: labourId, patientId: mother.id, facilityId: labour.facilityId, summary: `Delivered ${patientName(mother)}: ${DELIVERY_MODE_LABEL[data.mode].toLowerCase()}, ${born}${haemorrhage ? `, postpartum haemorrhage ${data.bloodLossMl} mL` : ""}` });
  return { labour: updated, babies, haemorrhage };
}
