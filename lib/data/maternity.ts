/**
 * Antenatal care: booking a pregnancy, antenatal clinic visits, the risk
 * score, and the maternity board (antenatal register, labour ward, recent
 * births). Labour and delivery are in labour.ts.
 */
import type { AntenatalVisit, FacilityScope, ID, ISODate, LabourRecord, Patient, Pregnancy } from "@/lib/types";
import { interpretVital, VITAL_SIGNS } from "@/lib/codes/loinc";
import { ageInYears, lagosDate, nowIso } from "@/lib/utils/time";
import { richTextLength } from "@/lib/utils/rich-text";
import { eddFromLmp, formatGestation, gestationDays, gestationWeeks, labourWarnings, nextContactDate, type LabourWarning } from "@/lib/utils/pregnancy";
import { assertCan, assertPatientAccess, inFacilities, requireFacility, resolveScope } from "./access";
import { scorePregnancy, type RiskScore } from "./antenatal-risk";
import { logAudit } from "./audit";
import { NotFoundError, RuleError } from "./errors";
import { antenatalVisitSchema, bookPregnancySchema, type AntenatalVisitInput, type BookPregnancyInput } from "./maternity-schemas";
import { getPatient, mrnAt, patientName } from "./patients";
import { activeOnly, findRecord, insertRecord, listRecords, updateRecord } from "./records";
import { staffName } from "./staff";

export interface PregnancySummary {
  pregnancy: Pregnancy;
  patient: Patient;
  name: string;
  mrn?: string;
  age: number;
  facilityName: string;
  /** "32 weeks 4 days" today, or at delivery for finished pregnancies */
  gestation: string;
  weeks: number;
  risk: RiskScore;
  lastVisit?: AntenatalVisit;
  visitCount: number;
  nextVisitDate?: ISODate;
  /** The next visit date has passed with no visit */
  missedVisit: boolean;
  /** "G2 P1" */
  obstetricCode: string;
  /** True at a primary care clinic: high-risk women should be referred */
  atPrimaryCare: boolean;
}

/** Visits for one pregnancy, oldest first. */
function visitsFor(pregnancyId: ID): AntenatalVisit[] {
  return activeOnly(listRecords("antenatalVisits"))
    .filter((v) => v.pregnancyId === pregnancyId)
    .sort((a, b) => a.visitAt.localeCompare(b.visitAt));
}

function summarise(pregnancy: Pregnancy, patient: Patient): PregnancySummary {
  const visits = visitsFor(pregnancy.id);
  const lastVisit = visits.at(-1);
  const labour = pregnancy.labourRecordId ? findRecord("labourRecords", pregnancy.labourRecordId) : undefined;
  // A finished pregnancy is measured at delivery, not today
  const at = new Date(labour?.delivery?.at ?? (pregnancy.episodeStatus === "ended" ? pregnancy.updatedAt : Date.now()));
  const facility = findRecord("facilities", pregnancy.facilityId);
  const nextVisitDate = lastVisit ? (lastVisit.nextVisitDate ?? nextContactDate(pregnancy.lmp, lastVisit.visitAt)) : nextContactDate(pregnancy.lmp, pregnancy.bookedAt);
  const active = pregnancy.episodeStatus === "active";
  return {
    pregnancy,
    patient,
    name: patientName(patient),
    mrn: mrnAt(patient, pregnancy.facilityId),
    age: ageInYears(patient.birthDate),
    facilityName: facility?.name ?? "",
    gestation: formatGestation(pregnancy.lmp, at),
    weeks: gestationWeeks(pregnancy.lmp, at),
    risk: scorePregnancy(pregnancy, visits, patient.birthDate, at),
    lastVisit,
    visitCount: visits.length,
    nextVisitDate: active ? nextVisitDate : undefined,
    missedVisit: active && !!nextVisitDate && nextVisitDate < lagosDate(),
    obstetricCode: `G${pregnancy.gravida} P${pregnancy.parity}`,
    atPrimaryCare: facility?.type === "clinic",
  };
}

// ─── The maternity board ────────────────────────────────────────────────

export interface LabourSummary {
  labour: LabourRecord;
  summary: PregnancySummary;
  latestDilatationCm?: number;
  hoursInLabour: number;
  warnings: LabourWarning[];
}

export interface BirthSummary {
  labour: LabourRecord;
  summary: PregnancySummary;
  babies: { label: string; patientId?: ID; weightGrams: number; apgar5: number; outcome: string }[];
}

export interface MaternityBoard {
  antenatal: PregnancySummary[];
  inLabour: LabourSummary[];
  births: BirthSummary[];
}

/** Births in the last six weeks (the postnatal period) show on the board. */
const RECENT_BIRTH_DAYS = 42;

export function getMaternityBoard(scope?: FacilityScope): MaternityBoard {
  assertCan("maternity", "view");
  const facilityIds = resolveScope(scope);
  const pregnancies = activeOnly(listRecords("pregnancies")).filter((p) => inFacilities(p.facilityId, facilityIds));
  const patientOf = (p: Pregnancy) => findRecord("patients", p.patientId);
  const since = new Date(Date.now() - RECENT_BIRTH_DAYS * 86_400_000).toISOString();
  const riskOrder = { high: 0, moderate: 1, low: 2 };

  const antenatal = pregnancies
    .filter((p) => p.episodeStatus === "active")
    .flatMap((p) => {
      const patient = patientOf(p);
      return patient ? [summarise(p, patient)] : [];
    })
    .sort((a, b) => riskOrder[a.risk.level] - riskOrder[b.risk.level] || b.weeks - a.weeks);

  const labours = activeOnly(listRecords("labourRecords")).filter((l) => inFacilities(l.facilityId, facilityIds));
  const inLabour = labours
    .filter((l) => l.labourStatus === "in-labour")
    .flatMap((labour) => {
      const pregnancy = findRecord("pregnancies", labour.pregnancyId);
      const patient = pregnancy && patientOf(pregnancy);
      if (!pregnancy || !patient) return [];
      return [{
        labour,
        summary: summarise(pregnancy, patient),
        latestDilatationCm: labour.entries.at(-1)?.dilatationCm,
        hoursInLabour: Math.round(((Date.now() - Date.parse(labour.admittedAt)) / 3_600_000) * 10) / 10,
        warnings: labourWarnings(labour),
      }];
    })
    .sort((a, b) => b.warnings.length - a.warnings.length);

  const births = labours
    .filter((l) => l.labourStatus === "delivered" && l.delivery && l.delivery.at >= since)
    .flatMap((labour) => {
      const pregnancy = findRecord("pregnancies", labour.pregnancyId);
      const patient = pregnancy && patientOf(pregnancy);
      if (!pregnancy || !patient) return [];
      return [{
        labour,
        summary: summarise(pregnancy, patient),
        babies: labour.delivery!.babies.map((b) => {
          const baby = b.patientId ? findRecord("patients", b.patientId) : undefined;
          return { label: baby ? patientName(baby) : b.sex === "female" ? "Baby girl" : "Baby boy", patientId: b.patientId, weightGrams: b.weightGrams, apgar5: b.apgar5, outcome: b.outcome };
        }),
      }];
    })
    .sort((a, b) => b.labour.delivery!.at.localeCompare(a.labour.delivery!.at));

  logAudit({ action: "list", resourceType: "EpisodeOfCare", summary: `Opened the maternity board (${antenatal.length} antenatal, ${inLabour.length} in labour)` });
  return { antenatal, inLabour, births };
}

// ─── One pregnancy ──────────────────────────────────────────────────────

export interface PregnancyDetail {
  summary: PregnancySummary;
  /** Newest first */
  visits: AntenatalVisit[];
  labour?: LabourRecord;
  warnings: LabourWarning[];
  names: Record<ID, string>;
}

/** Everything about one pregnancy. Opening it counts as reading her record. */
export function getPregnancy(id: ID): PregnancyDetail {
  assertCan("maternity", "view");
  const pregnancy = findRecord("pregnancies", id);
  if (!pregnancy || pregnancy.recordStatus !== "active") throw new NotFoundError("Pregnancy", id);
  const patient = getPatient(pregnancy.patientId); // access check + audit
  const labour = pregnancy.labourRecordId ? findRecord("labourRecords", pregnancy.labourRecordId) : undefined;
  const names: Record<ID, string> = {};
  for (const p of listRecords("practitioners")) names[p.id] = staffName(p);
  for (const b of labour?.delivery?.babies ?? []) {
    const baby = b.patientId ? findRecord("patients", b.patientId) : undefined;
    if (baby) names[baby.id] = patientName(baby);
  }
  return {
    summary: summarise(pregnancy, patient),
    visits: visitsFor(id).reverse(),
    labour,
    warnings: labour?.labourStatus === "in-labour" ? labourWarnings(labour) : [],
    names,
  };
}

/** A patient's pregnancies for the chart, newest first. */
export function getPatientPregnancies(patientId: ID): PregnancySummary[] {
  assertCan("maternity", "view");
  const patient = findRecord("patients", patientId);
  if (!patient) throw new NotFoundError("Patient", patientId);
  assertPatientAccess(patient);
  return activeOnly(listRecords("pregnancies"))
    .filter((p) => p.patientId === patientId)
    .sort((a, b) => b.bookedAt.localeCompare(a.bookedAt))
    .map((p) => summarise(p, patient));
}

// ─── Booking ────────────────────────────────────────────────────────────

/** Book a pregnancy at the facility chosen in the switcher. One active pregnancy at a time. */
export function bookPregnancy(patientId: ID, input: BookPregnancyInput): Pregnancy {
  const user = assertCan("maternity", "create");
  const patient = findRecord("patients", patientId);
  if (!patient) throw new NotFoundError("Patient", patientId);
  assertPatientAccess(patient);
  const facilityId = requireFacility();
  const data = bookPregnancySchema.parse(input);
  if (patient.gender !== "female") throw new RuleError("Only a female patient can be booked for antenatal care.");
  const age = ageInYears(patient.birthDate);
  if (age < 10 || age > 55) throw new RuleError(`Check her date of birth: she is ${age} years old.`);
  const open = activeOnly(listRecords("pregnancies")).find((p) => p.patientId === patientId && (p.episodeStatus === "active" || p.episodeStatus === "in-labour"));
  if (open) throw new RuleError(`She already has a pregnancy on record (booked ${lagosDate(open.bookedAt)}). Use that one.`);
  if (data.lmp > lagosDate()) throw new RuleError("The last menstrual period cannot be in the future.");
  const days = gestationDays(data.lmp);
  if (days < 28) throw new RuleError("That LMP is less than 4 weeks ago. Check the date.");
  if (days > 43 * 7) throw new RuleError("That LMP is more than 43 weeks ago. Check the date.");

  const pregnancy = insertRecord(
    "pregnancies",
    {
      resourceType: "EpisodeOfCare",
      facilityId,
      patientId,
      lmp: data.lmp,
      edd: eddFromLmp(data.lmp),
      gravida: data.gravida,
      parity: data.parity,
      history: {
        previousCaesarean: data.previousCaesarean,
        previousStillbirthOrLoss: data.previousStillbirthOrLoss,
        previousPostpartumHaemorrhage: data.previousPostpartumHaemorrhage,
        multiplePregnancy: data.multiplePregnancy,
        diabetes: data.diabetes,
        chronicHypertension: data.chronicHypertension,
        hivPositive: data.hivPositive,
        // Her genotype on file counts even if the box was not ticked
        sickleCellDisease: data.sickleCellDisease || patient.genotype === "SS",
        heightCm: data.heightCm,
      },
      bookedAt: nowIso(),
      bookedBy: user.id,
      episodeStatus: "active",
    },
    user.id,
    "preg",
  );
  logAudit({ action: "create", resourceType: "EpisodeOfCare", resourceId: pregnancy.id, patientId, facilityId, summary: `Booked pregnancy at ${formatGestation(data.lmp)} (G${data.gravida} P${data.parity})` });
  return pregnancy;
}

// ─── Antenatal visits ───────────────────────────────────────────────────

/**
 * Record an antenatal visit. Blood pressure and weight are also saved as
 * vital-sign Observations, so they show on the chart and the timeline.
 * Returns the visit and the new risk score.
 */
export function recordAntenatalVisit(pregnancyId: ID, input: AntenatalVisitInput): { visit: AntenatalVisit; risk: RiskScore } {
  const user = assertCan("maternity", "create");
  // The visit records blood pressure and weight, and only doctors and nurses take vital signs
  assertCan("vitals", "create");
  const pregnancy = findRecord("pregnancies", pregnancyId);
  if (!pregnancy) throw new NotFoundError("Pregnancy", pregnancyId);
  const patient = findRecord("patients", pregnancy.patientId)!;
  assertPatientAccess(patient);
  if (pregnancy.episodeStatus !== "active") throw new RuleError("This pregnancy is no longer in antenatal care.");
  const facilityId = requireFacility();
  const data = antenatalVisitSchema.parse(input);
  if (data.diastolic >= data.systolic) throw new RuleError("The diastolic pressure must be lower than the systolic.");
  const at = nowIso();

  const visit = insertRecord(
    "antenatalVisits",
    {
      resourceType: "AntenatalVisit",
      facilityId,
      patientId: patient.id,
      pregnancyId,
      visitAt: at,
      gestationWeeks: gestationWeeks(pregnancy.lmp),
      systolic: data.systolic,
      diastolic: data.diastolic,
      weightKg: data.weightKg,
      fundalHeightCm: data.fundalHeightCm,
      fetalHeartRate: data.fetalHeartRate,
      presentation: data.presentation,
      proteinuria: data.proteinuria,
      oedema: data.oedema,
      haemoglobin: data.haemoglobin,
      vaginalBleeding: data.vaginalBleeding,
      reducedFetalMovements: data.reducedFetalMovements,
      note: data.note || undefined,
      nextVisitDate: nextContactDate(pregnancy.lmp),
      seenBy: user.id,
    },
    user.id,
    "anc",
  );

  // Blood pressure and weight as LOINC vital signs
  const vitals = { systolic: data.systolic, diastolic: data.diastolic, weight: data.weightKg };
  for (const key of ["systolic", "diastolic", "weight"] as const) {
    const value = vitals[key];
    if (value === undefined) continue;
    const def = VITAL_SIGNS[key];
    insertRecord(
      "observations",
      {
        resourceType: "Observation", facilityId, patientId: patient.id, category: "vital-signs",
        code: { system: "LOINC", code: def.code, display: def.display },
        valueQuantity: { value, unit: def.unit }, referenceRange: def.range, interpretation: interpretVital(key, value),
        observationStatus: "final", effectiveAt: at, performerId: user.id,
      },
      user.id,
      "obs",
    );
  }

  const risk = scorePregnancy(pregnancy, visitsFor(pregnancyId), patient.birthDate);
  logAudit({ action: "create", resourceType: "AntenatalVisit", resourceId: visit.id, patientId: patient.id, facilityId, summary: `Antenatal visit at ${visit.gestationWeeks} weeks, BP ${data.systolic}/${data.diastolic} (${risk.level} risk)` });
  return { visit, risk };
}

/** Close a pregnancy that ended without a delivery here (miscarriage, moved away). Kept, never deleted. */
export function endPregnancy(pregnancyId: ID, reason: string): Pregnancy {
  const user = assertCan("maternity", "update");
  const pregnancy = findRecord("pregnancies", pregnancyId);
  if (!pregnancy) throw new NotFoundError("Pregnancy", pregnancyId);
  assertPatientAccess(findRecord("patients", pregnancy.patientId)!);
  if (pregnancy.episodeStatus !== "active") throw new RuleError("Only a pregnancy in antenatal care can be closed this way.");
  if (richTextLength(reason) < 5) throw new RuleError("Say why the pregnancy record is being closed.");
  const updated = updateRecord("pregnancies", pregnancyId, { episodeStatus: "ended", endReason: reason.trim() }, user.id);
  logAudit({ action: "update", resourceType: "EpisodeOfCare", resourceId: pregnancyId, patientId: pregnancy.patientId, facilityId: pregnancy.facilityId, summary: "Closed pregnancy record", reason: reason.trim() });
  return updated;
}
