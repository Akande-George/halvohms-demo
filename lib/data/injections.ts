/**
 * Clinic injection courses: injections a patient comes back for on a
 * schedule (a weekly epoetin, a 3-monthly contraceptive, a 5-day ceftriaxone).
 * The doctor prescribes the course; every dose is booked as an InjectionDose.
 * When the patient comes in, a nurse records the injection: who gave it,
 * when, and where on the body. A small fee goes on the bill.
 */
import type { FacilityScope, ID, InjectionCourse, InjectionDose, InjectionSite, MedicationRequest } from "@/lib/types";
import { isRichText, richTextLength } from "@/lib/utils/rich-text";
import { addDays, lagosDate, nowIso } from "@/lib/utils/time";
import { assertCan, assertFacilityAccess, assertPatientAccess, inFacilities, resolveScope } from "./access";
import { logAudit } from "./audit";
import { postCharge } from "./billing";
import { NotFoundError, RuleError } from "./errors";
import { assertAlive } from "./patients";
import { activeOnly, findRecord, insertRecord, listRecords, updateRecord } from "./records";
import { staffName } from "./staff";
import { courseDates, doseState, SITE_LABEL, type DoseState } from "./injection-schedule";

export { courseDates, doseState, everyLabel, INJECTION_ROUTES, SITE_LABEL, type DoseState } from "./injection-schedule";
import { INJECTION_ROUTES } from "./injection-schedule";

/** Check a course when it is prescribed. Throws a RuleError if something is wrong. */
export function assertCourseAllowed(route: string, course: InjectionCourse): void {
  if (!INJECTION_ROUTES.has(route)) throw new RuleError("Only injections (IM, IV or SC) can be booked as a clinic course.");
  const today = lagosDate();
  if (course.firstDate < today) throw new RuleError("The first injection cannot be in the past.");
  if (course.firstDate > addDays(today, 60)) throw new RuleError("Start the course within the next 60 days.");
}

/** Book every dose of a new course. No permission check: prescribing was already checked. */
export function bookCourseDoses(request: MedicationRequest, actorId: ID): InjectionDose[] {
  if (!request.injectionCourse) return [];
  return courseDates(request.injectionCourse).map((date, i) =>
    insertRecord(
      "injectionDoses",
      { resourceType: "MedicationAdministration", facilityId: request.facilityId, patientId: request.patientId, medicationRequestId: request.id, doseNumber: i + 1, scheduledDate: date, doseStatus: "scheduled" },
      actorId,
      "inj",
    ),
  );
}

/** Cancel the doses still to come (course stopped, or the patient died). No permission check. */
export function cancelRemainingDoses(filter: { medicationRequestId?: ID; patientId?: ID }, reason: string, actorId: ID): number {
  const doses = listRecords("injectionDoses").filter(
    (d) => d.doseStatus === "scheduled" && (filter.medicationRequestId ? d.medicationRequestId === filter.medicationRequestId : d.patientId === filter.patientId),
  );
  for (const d of doses) updateRecord("injectionDoses", d.id, { doseStatus: "cancelled", cancelReason: reason }, actorId);
  return doses.length;
}

export interface DoseRow {
  dose: InjectionDose;
  state: DoseState;
  givenByName?: string;
}

export interface InjectionCourseView {
  request: MedicationRequest;
  course: InjectionCourse;
  doses: DoseRow[];
  given: number;
  missed: number;
  next?: DoseRow;
  prescriberName: string;
}

function toRow(dose: InjectionDose, today: string): DoseRow {
  const nurse = dose.givenBy ? findRecord("practitioners", dose.givenBy) : undefined;
  return { dose, state: doseState(dose, today), givenByName: nurse ? staffName(nurse) : undefined };
}

/** A patient's injection courses with every dose, newest course first. For the chart. */
export function getInjectionCourses(patientId: ID): InjectionCourseView[] {
  assertCan("prescriptions", "view");
  const patient = findRecord("patients", patientId);
  if (!patient) throw new NotFoundError("Patient", patientId);
  assertPatientAccess(patient);
  const today = lagosDate();
  const doses = activeOnly(listRecords("injectionDoses")).filter((d) => d.patientId === patientId);
  return activeOnly(listRecords("medicationRequests"))
    .filter((r) => r.patientId === patientId && r.injectionCourse)
    .sort((a, b) => b.authoredAt.localeCompare(a.authoredAt))
    .map((request) => {
      const rows = doses.filter((d) => d.medicationRequestId === request.id).sort((a, b) => a.doseNumber - b.doseNumber).map((d) => toRow(d, today));
      const prescriber = findRecord("practitioners", request.requesterId);
      return {
        request,
        course: request.injectionCourse!,
        doses: rows,
        given: rows.filter((r) => r.state === "given").length,
        missed: rows.filter((r) => r.state === "missed").length,
        next: rows.find((r) => r.state === "due" || r.state === "missed" || r.state === "upcoming"),
        prescriberName: prescriber ? staffName(prescriber) : "Doctor",
      };
    });
}

export interface ClinicDoseRow extends DoseRow {
  patientId: ID;
  patientName: string;
  mrn: string;
  medication: string;
  dose: InjectionDose;
  totalDoses: number;
}

/**
 * The injection clinic for the nurses: due today, overdue in the last 30 days,
 * and given today. Each row is one injection.
 */
export function getInjectionClinic(scope?: FacilityScope): { due: ClinicDoseRow[]; overdue: ClinicDoseRow[]; givenToday: ClinicDoseRow[] } {
  assertCan("medication-administration", "view");
  const ids = resolveScope(scope);
  const today = lagosDate();
  const monthAgo = addDays(today, -30);
  const all = activeOnly(listRecords("injectionDoses")).filter((d) => inFacilities(d.facilityId, ids));
  // Doses are given in order, so each course shows only its earliest dose still to give
  const earliest = new Map<ID, InjectionDose>();
  for (const d of all) {
    if (d.doseStatus !== "scheduled") continue;
    const current = earliest.get(d.medicationRequestId);
    if (!current || d.doseNumber < current.doseNumber) earliest.set(d.medicationRequestId, d);
  }
  const rows = all
    .filter((d) => (d.doseStatus === "scheduled" && earliest.get(d.medicationRequestId)?.id === d.id && d.scheduledDate <= today && d.scheduledDate >= monthAgo) || (d.doseStatus === "given" && lagosDate(d.givenAt!) === today))
    .map((d): ClinicDoseRow => {
      const p = findRecord("patients", d.patientId);
      const rx = findRecord("medicationRequests", d.medicationRequestId);
      return {
        ...toRow(d, today),
        patientId: d.patientId,
        patientName: p ? `${p.name.given} ${p.name.family}` : "Unknown",
        mrn: p?.mrns.find((m) => m.facilityId === d.facilityId)?.mrn ?? "",
        medication: rx ? `${rx.genericName} ${rx.dose} ${rx.route}` : "Injection",
        totalDoses: rx?.injectionCourse?.doses ?? 1,
      };
    })
    .sort((a, b) => a.dose.scheduledDate.localeCompare(b.dose.scheduledDate) || a.patientName.localeCompare(b.patientName));
  return { due: rows.filter((r) => r.state === "due"), overdue: rows.filter((r) => r.state === "missed"), givenToday: rows.filter((r) => r.state === "given") };
}

/**
 * A nurse records that they gave an injection. They are recorded as the one
 * who gave it. A dose can be given up to 2 days early, or late (it is noted).
 */
export function recordInjection(doseId: ID, input: { site: InjectionSite | ""; note?: string }): InjectionDose {
  const user = assertCan("medication-administration", "create");
  const dose = findRecord("injectionDoses", doseId);
  if (!dose || dose.recordStatus !== "active") throw new NotFoundError("Injection", doseId);
  assertFacilityAccess(user, dose.facilityId, "This injection");
  const patient = findRecord("patients", dose.patientId);
  if (!patient) throw new NotFoundError("Patient", dose.patientId);
  assertPatientAccess(patient);
  assertAlive(patient);
  if (dose.doseStatus === "given") throw new RuleError("This injection has already been given.");
  if (dose.doseStatus === "cancelled") throw new RuleError("This injection was cancelled.");
  if (!input.site || !(input.site in SITE_LABEL)) throw new RuleError("Choose where the injection was given.");
  const today = lagosDate();
  if (dose.scheduledDate > addDays(today, 2)) throw new RuleError(`Dose ${dose.doseNumber} is not due until ${dose.scheduledDate}. It can be given at most 2 days early.`);
  // An earlier dose still waiting should be given (or cancelled) first, so the doses stay in order
  const earlier = listRecords("injectionDoses").find((d) => d.medicationRequestId === dose.medicationRequestId && d.doseStatus === "scheduled" && d.doseNumber < dose.doseNumber);
  if (earlier) throw new RuleError(`Dose ${earlier.doseNumber} has not been given yet. Give the doses in order.`);
  const rx = findRecord("medicationRequests", dose.medicationRequestId);
  if (!rx || rx.requestStatus === "cancelled") throw new RuleError("This course has been stopped.");

  const late = dose.scheduledDate < today ? Math.round((Date.parse(today) - Date.parse(dose.scheduledDate)) / 86_400_000) : 0;
  const lateText = late ? `Given ${late} day${late === 1 ? "" : "s"} late` : "";
  const typed = input.note?.trim() ?? "";
  // A formatted (rich text) note keeps its HTML, so the "late" line goes in its own paragraph
  const note = (isRichText(typed) ? (lateText ? `<p>${lateText}.</p>${typed}` : typed) : [lateText, typed].filter(Boolean).join(". ")) || undefined;
  const updated = updateRecord("injectionDoses", dose.id, { doseStatus: "given", givenAt: nowIso(), givenBy: user.id, site: input.site, note }, user.id);
  postCharge({ patientId: dose.patientId, facilityId: dose.facilityId, category: "procedure", code: "NURS-INJ", description: `Injection given: ${rx.genericName} (dose ${dose.doseNumber})`, sourceType: "InjectionDose", sourceId: dose.id }, user.id);
  // The last dose finishes the course
  const total = rx.injectionCourse?.doses ?? 0;
  if (dose.doseNumber >= total && !listRecords("injectionDoses").some((d) => d.medicationRequestId === rx.id && d.doseStatus === "scheduled" && d.id !== dose.id)) {
    updateRecord("medicationRequests", rx.id, { requestStatus: "completed" }, user.id);
  }
  logAudit({ action: "create", resourceType: "MedicationAdministration", resourceId: dose.id, patientId: dose.patientId, facilityId: dose.facilityId, summary: `Gave ${rx.genericName} ${rx.dose} ${rx.route}, dose ${dose.doseNumber} of ${total} (${SITE_LABEL[input.site]})${late ? `, ${late} day(s) late` : ""}` });
  return updated;
}

/** The doctor stops a course. Doses still to come are cancelled; given ones stay on record. */
export function stopInjectionCourse(medicationRequestId: ID, reason: string): MedicationRequest {
  const user = assertCan("prescriptions", "update");
  const rx = findRecord("medicationRequests", medicationRequestId);
  if (!rx || !rx.injectionCourse) throw new NotFoundError("Injection course", medicationRequestId);
  assertFacilityAccess(user, rx.facilityId, "This course");
  if (rx.requestStatus === "cancelled" || rx.requestStatus === "completed") throw new RuleError("This course has already ended.");
  if (richTextLength(reason) < 5) throw new RuleError("Give a short reason for stopping the course.");
  const cancelled = cancelRemainingDoses({ medicationRequestId: rx.id }, reason.trim(), user.id);
  const updated = updateRecord("medicationRequests", rx.id, { requestStatus: "cancelled" }, user.id);
  logAudit({ action: "status-change", resourceType: "MedicationRequest", resourceId: rx.id, patientId: rx.patientId, facilityId: rx.facilityId, reason: reason.trim(), summary: `Stopped the ${rx.genericName} injection course (${cancelled} dose(s) cancelled)` });
  return updated;
}
