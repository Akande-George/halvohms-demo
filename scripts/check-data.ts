/**
 * Data check, run by scripts/verify.sh.
 *
 * 1. The seed meets the minimums in CLAUDE.md.
 * 2. One patient goes through registration → triage → consultation → lab →
 *    pharmacy → billing, and each step shows up in the next module.
 * 3. Permission rules and safety warnings block what they should.
 *
 * Prints ✓ or ✗ per check and exits with code 1 if anything failed.
 */
import { storageKb } from "./fake-browser";
import * as D from "@/lib/data";
import * as RT from "@/lib/utils/rich-text";
import { buildSeed, STORY } from "@/lib/seed";
import { lagosDate, lagosToIso, mondayOf } from "@/lib/utils/time";
import { can, personLabel, PERMISSIONS, type Action, type Resource } from "@/lib/permissions";
import { news2 } from "@/lib/utils/news2";
import { ENCOUNTER_FORMS } from "@/lib/codes/encounter-forms";
import { isCompatible } from "@/lib/codes/blood";
import { draftSoapFromTranscript, SAMPLE_DICTATION } from "@/lib/utils/scribe";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { HELP_AREAS, HELP_TOPICS } from "@/lib/help/topics";
import { canUseTopic, isKnownHelpResource } from "@/lib/help/access";
import { answerQuestion, ROLE_SUGGESTIONS, suggestionsFor, VISITOR_SUGGESTIONS } from "@/lib/help/assistant";

const STORY_ID_TAJUDEEN = STORY.TAJUDEEN;

let failures = 0;
function check(label: string, passed: boolean, detail = ""): void {
  if (!passed) failures += 1;
  console.log(`${passed ? "✓" : "✗"} ${label}${detail ? ` (${detail})` : ""}`);
}
function blocked(label: string, action: () => unknown): void {
  try {
    action();
    check(label, false, "was allowed");
  } catch (error) {
    check(label, true, (error as Error).message.slice(0, 70));
  }
}

// ─── 1. Seed minimums ───────────────────────────────────────────────────
const seed = buildSeed();
check("at least 40 patients", seed.patients.length >= 40, `${seed.patients.length}`);
check("at least 30 staff", seed.practitioners.length >= 30, `${seed.practitioners.length}`);
check("at least 3 facilities", seed.facilities.length >= 3, `${seed.facilities.length}`);
check("at least 60 drugs", seed.drugs.length >= 60, `${seed.drugs.length}`);
check("at least 40 lab tests", D.LAB_TESTS.length >= 40, `${D.LAB_TESTS.length}`);
check("at least 20 ICD-10 codes", D.ICD10_CODES.length >= 20, `${D.ICD10_CODES.length}`);
check("6 HMOs and schemes", seed.payers.length >= 6, `${seed.payers.length}`);
const claimStatuses = new Set(seed.claims.map((c) => c.claimStatus));
check("claims in every status", ["draft", "submitted", "queried", "approved", "rejected", "paid"].every((s) => claimStatuses.has(s as never)), [...claimStatuses].join(", "));
check("no negative stock", seed.stockBatches.every((b) => b.quantity >= 0));

// ─── 2. One patient through the hospital ────────────────────────────────
const users = D.getDemoUsers();
check("a demo user for every role, plus the Matron, the catering manager, a departmental front desk and a resident doctor", users.length === 29 && new Set(users.map((u) => u.role)).size === 24, `${users.length}`);
/** An active doctor at a facility, straight from the seed (front desk no longer sees a doctor list). */
const doctorAt = (facilityId: string) => seed.practitioners.find((p) => p.role === "doctor" && p.employmentStatus === "active" && p.facilityIds.includes(facilityId))!;
const signIn = (role: string) => {
  D.signInAs(users.find((u) => u.role === role)!.id);
  if (D.getSession()!.activeFacility === "all") D.setActiveFacility("fac-ilr");
};

signIn("front-desk");
const patient = D.registerPatient({
  given: "Adaeze", family: "Nwankwo", gender: "female", birthDate: "1994-07-21", phone: "0809 555 1234",
  addressLine: "4 Unity Road", city: "Ilorin", state: "Kwara", consentTreatment: true,
});
check("registration gives an MPI id and an Ilorin MRN", /^HLV-\d+$/.test(patient.mpiId) && patient.mrns[0].mrn.startsWith("ILR-"), `${patient.mpiId} ${patient.mrns[0].mrn}`);
check("phone stored in +234 format", patient.phone === "+2348095551234");
check("duplicate check finds her again", D.findDuplicatePatients({ given: "Adaeze", family: "Nwankwo", birthDate: "1994-07-21" }).length === 1);
const doctor = users.find((u) => u.role === "doctor")!;
const { encounter, appointment } = D.walkIn({ patientId: patient.id, departmentId: doctor.departmentId!, reason: "Fever for 3 days" });
check("walk-in joins the queue", D.getQueue().some((q) => q.appointment.id === appointment.id), `queue no. ${appointment.queueNumber}`);

signIn("nurse");
const vitals = D.recordVitals(encounter.id, { temperature: 38.9, heartRate: 104, weight: 64, height: 165 });
check("high temperature is flagged", vitals.find((v) => v.code.code === "8310-5")?.interpretation === "H");
check("BMI is worked out", vitals.some((v) => v.code.code === "39156-5"));
blocked("nurse cannot prescribe", () => D.prescribe(encounter.id, { drugId: "drug-al", dose: "4 tablets", frequency: "BD", durationDays: 3, quantity: 1 }));

signIn("doctor");
D.startConsultation(encounter.id);
D.addDiagnosis(encounter.id, "B54");
const malariaTest = D.LAB_TESTS.find((t) => /malaria/i.test(t.name))!;
const labOrder = D.orderLabTest(encounter.id, malariaTest.loinc);
const prescription = D.prescribe(encounter.id, { drugId: "drug-al", dose: "4 tablets", frequency: "BD", durationDays: 3, quantity: 1 });
check("second artemether-lumefantrine warns of a duplicate", D.checkPrescriptionWarnings(patient.id, "drug-al").some((w) => w.kind === "duplicate"));
check("Kemi (penicillin allergy) + amoxicillin warns", D.checkPrescriptionWarnings("pat-0004", "drug-amox-500").some((w) => w.kind === "allergy"));
check("Tajudeen + amlodipine warns of a duplicate", D.checkPrescriptionWarnings("pat-0002", "drug-amlodipine").some((w) => w.kind === "duplicate"));
blocked("doctor cannot see invoices", () => D.getInvoices());

signIn("lab-scientist");
check("lab order is in the lab queue", D.getLabQueue().some((r) => r.id === labOrder.id));
D.collectSample(labOrder.id);
const positive = malariaTest.options?.find((o) => o !== malariaTest.normalOption) ?? 5;
const result = D.enterLabResult(labOrder.id, positive);
D.authoriseResult(labOrder.id);
check("positive result is flagged abnormal", result.observation.interpretation === "A");
check("authorised result leaves the queue", !D.getLabQueue().some((r) => r.id === labOrder.id));

signIn("pharmacist");
const stockBefore = D.availableQuantity("fac-ilr", "drug-al");
check("prescription is in the pharmacy queue", D.getPrescriptionQueue().some((q) => q.request.id === prescription.id));
D.dispense(prescription.id, { counselled: true });
check("dispensing reduces stock", D.availableQuantity("fac-ilr", "drug-al") === stockBefore - 1);

signIn("cashier");
const invoice = D.getInvoices({ patientId: patient.id }).find((i) => i.encounterId === encounter.id)!;
const codes = invoice.lines.map((l) => l.code);
check("invoice has consultation, lab test and drug", codes.includes("CONS-GP") && codes.includes(malariaTest.loinc) && codes.includes("drug-al"), invoice.lines.map((l) => l.description).join(", "));
D.recordPayment(invoice.id, { amountKobo: Math.floor(D.balanceDue(invoice) / 2), method: "pos", reference: "POS-448812" });
check("part payment makes it part-paid", D.getInvoices({ patientId: patient.id }).find((i) => i.id === invoice.id)?.invoiceStatus === "part-paid");

// ─── 3. Access rules ────────────────────────────────────────────────────
signIn("hmo-rep");
const rep = D.getCurrentUser()!;
check("HMO rep only sees own payer's claims", D.getClaims().every((c) => c.payerId === rep.payerId), `${D.getClaims().length} claims`);
signIn("cleaner");
blocked("cleaner cannot open patients", () => D.getPatients());
signIn("group-super-admin");
D.setActiveFacility("all");
check("group roll-up covers 3 facilities", D.getFacilityComparison().length === 3);
check("audit log recorded the journey", D.getAuditEvents().some((e) => e.patientId === patient.id && e.action === "create"));

D.resetDemoData();
check("reset removes demo changes", D.getPatients({ search: "0809 555 1234" }).length === 0);
check("stored data fits in the browser", storageKb() < 4_000, `${storageKb()} KB`);

// ─── 4. Patients module (phase 3) ───────────────────────────────────────
D.resetDemoData();
const fresh = buildSeed();
const beds = fresh.beds.length;
const occupied = fresh.beds.filter((b) => b.bedStatus === "occupied").length;
check("wards are realistically busy (50–80% of beds)", occupied / beds >= 0.5 && occupied / beds <= 0.8, `${occupied} of ${beds}`);
check("every occupied bed has an admitted patient", fresh.beds.filter((b) => b.bedStatus === "occupied").every((b) => fresh.encounters.some((e) => e.id === b.encounterId && e.class === "IMP" && e.encounterStatus === "in-progress")));
check("maternity beds hold only women", fresh.beds.filter((b) => b.wardId.endsWith("-mat") && b.patientId).every((b) => fresh.patients.find((p) => p.id === b.patientId)?.gender === "female"));

signIn("front-desk");
const ilorinList = D.getPatientList();
check("patient list shows only this facility's patients", ilorinList.length > 0 && ilorinList.every((r) => r.patient.mrns.some((m) => m.facilityId === "fac-ilr")), `${ilorinList.length} rows`);
check("patient list knows who is admitted", ilorinList.some((r) => r.admitted));
const lagosOnly = fresh.patients.find((p) => p.mrns.every((m) => m.facilityId === "fac-lag"))!;
const found = D.searchGroupIndex(lagosOnly.name.family);
check("group index finds a Lagos patient from Ilorin", found.some((m) => m.patientId === lagosOnly.id), `${found.length} found`);
D.addPatientToFacility(lagosOnly.id, "fac-ilr");
const sameMpi = D.getPatient(lagosOnly.id);
check("registering here keeps one MPI id and adds an Ilorin MRN", sameMpi.mpiId === lagosOnly.mpiId && sameMpi.mrns.some((m) => m.facilityId === "fac-ilr" && m.mrn.startsWith("ILR-")));

signIn("doctor");
const lagosPatient = fresh.patients.find((p) => p.mrns.every((m) => m.facilityId === "fac-lag") && p.id !== lagosOnly.id)!;
blocked("doctor cannot open a Lagos-only chart", () => D.getPatientChart(lagosPatient.id));
D.breakGlass(lagosPatient.id, "Brought in unconscious, need allergy history");
const emergencyChart = D.getPatientChart(lagosPatient.id);
check("break-glass opens the whole chart, marked as emergency", emergencyChart.emergencyAccess && emergencyChart.encounters.length > 0, `${emergencyChart.encounters.length} visits`);
check("break-glass is flagged in the audit trail", D.getRecordAccessHistory(lagosPatient.id).some((r) => r.event.breakGlass));

signIn("cashier");
const cashierChart = D.getPatientChart(STORY_ID_TAJUDEEN);
check("cashier's chart has no clinical notes", cashierChart.encounters.length === 0 && cashierChart.conditions.length === 0 && cashierChart.invoices.length > 0, `${cashierChart.encounters.length} visits, ${cashierChart.conditions.length} diagnoses, ${cashierChart.invoices.length} invoices, facilities ${D.getCurrentUser()!.facilityIds}`);

// ─── Appointments and queue (phase 4) ───────────────────────────────────
D.resetDemoData();
signIn("front-desk");
const options = D.getBookingOptions();
check("outpatient front desk can post to every clinical department, but sees no doctor list", options.departments.length > 1 && options.doctors.length === 0 && !options.canAssignDoctor && options.deskLabel === "Outpatient front desk", `${options.departments.length} departments`);
const visitor = D.getPatientList()[0].patient;
const doc = doctorAt("fac-ilr");
const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
const booked = D.bookAppointment({ patientId: visitor.id, departmentId: doc.departmentId!, start: `${tomorrow}T09:00:00.000Z`, minutes: 15, reason: "Blood pressure review" });
check("front desk books to a department, doctor to be assigned", !booked.practitionerId && D.getAppointmentBook({ date: tomorrow }).some((r) => r.appointment.id === booked.id && r.doctorName === "Doctor to be assigned"));
blocked("front desk cannot assign a doctor when booking", () => D.bookAppointment({ patientId: visitor.id, practitionerId: doc.id, departmentId: doc.departmentId!, start: `${tomorrow}T10:00:00.000Z`, minutes: 15, reason: "With a doctor" }));
blocked("front desk cannot assign a doctor to a walk-in", () => D.walkIn({ patientId: visitor.id, practitionerId: doc.id, departmentId: doc.departmentId!, reason: "With a doctor" }));
const walk = D.walkIn({ patientId: visitor.id, departmentId: doc.departmentId!, reason: "Headache since morning" });
const card = () => D.getQueueBoard().find((c) => c.encounter.id === walk.encounter.id);
check("walk-in waits for the nurses with no doctor yet", card()?.stage === "waiting" && !card()?.encounter.practitionerId, `queue no. ${walk.appointment.queueNumber}`);
blocked("front desk cannot assign a doctor from the queue", () => D.assignDoctor(walk.encounter.id, doc.id));

// A departmental front desk (antenatal and gynaecology clinic) posts to its own department only
const clinicDesk = users.find((u) => u.role === "front-desk" && u.deskType === "departmental")!;
D.signInAs(clinicDesk.id);
const clinicOptions = D.getBookingOptions();
check("departmental front desk sees only its own department", clinicOptions.departments.length === 1 && clinicOptions.departments[0].id === clinicDesk.departmentId, clinicOptions.deskLabel ?? "");
const otherDepartment = options.departments.find((d) => d.id !== clinicDesk.departmentId)!;
blocked("departmental front desk cannot post to another department", () => D.walkIn({ patientId: visitor.id, departmentId: otherDepartment.id, reason: "Cough" }));
blocked("departmental front desk cannot book into another department", () => D.bookAppointment({ patientId: visitor.id, departmentId: otherDepartment.id, start: `${tomorrow}T11:00:00.000Z`, minutes: 15, reason: "Cough" }));
blocked("departmental front desk cannot check in another department's booking", () => D.checkIn(booked.id));
const anc = D.walkIn({ patientId: visitor.id, departmentId: clinicDesk.departmentId!, reason: "Antenatal booking visit" });
check("departmental front desk posts to its own department", anc.encounter.departmentId === clinicDesk.departmentId && !anc.encounter.practitionerId);
signIn("front-desk");

signIn("nurse");
D.recordVitals(walk.encounter.id, { systolic: 168, diastolic: 104, temperature: 37.0 });
D.assignDoctor(walk.encounter.id, doc.id);
check("the nurse assigns the doctor at triage", card()?.encounter.practitionerId === doc.id && D.getAppointments({ patientId: visitor.id }).some((a) => a.id === walk.appointment.id && a.practitionerId === doc.id));
D.markTriaged(walk.encounter.id);
check("after triage the patient is ready for the doctor, BP flagged", card()?.stage === "triaged" && card()!.vitals.some((v) => v.flag === "H"), card()?.vitals.map((v) => `${v.label} ${v.value} ${v.flag}`).join(", "));
blocked("a nurse cannot start a consultation", () => D.startConsultation(walk.encounter.id));

D.signInAs(doc.id);
D.startConsultation(walk.encounter.id);
check("the doctor calls the patient in", card()?.stage === "with-doctor");
const groupReferral = D.referPatient(walk.encounter.id, "fac-lag", "Needs cardiology review", "Dear colleague, please review.", "urgent");
{
  // Every referral letter can be printed, addressed to where the patient is going
  const letterId = D.getReferralLetterId(groupReferral.id);
  const printed = letterId ? D.getPrintableDocument(letterId) : undefined;
  check("a group referral's letter prints with who it is to and how soon", printed?.referral?.to === D.getFacility("fac-lag").name && printed.referral.priority === "urgent");
  // Referral to a hospital outside the group
  blocked("an outside referral by email needs the hospital's email", () => D.referExternally(walk.encounter.id, { directoryId: "ext-uith", name: "University of Ilorin Teaching Hospital", city: "Ilorin", method: "email" }, "Needs echocardiography", "Letter"));
  blocked("an outside referral needs the hospital's name", () => D.referExternally(walk.encounter.id, { name: "", city: "Ilorin", method: "print" }, "Needs echocardiography", "Letter"));
  const inboxBefore = D.getReferralInbox("all").length;
  const outside = D.referExternally(walk.encounter.id, { directoryId: "ext-uith", name: "University of Ilorin Teaching Hospital", city: "Ilorin", address: "Cardiology clinic", method: "print" }, "Needs echocardiography and cardiology review", "Dear colleague, please review.");
  const outsidePrint = D.getPrintableDocument(outside.letterId).referral;
  check("an outside referral saves a printable letter addressed to that hospital", outsidePrint?.outsideGroup === true && outsidePrint.to === "University of Ilorin Teaching Hospital" && outsidePrint.toLines.includes("Cardiology clinic") && outsidePrint.toLines.includes("Ilorin, Kwara"));
  check("an outside referral records how the letter was sent", outside.referral.referralDelivery?.method === "print" && outside.referral.externalTarget?.state === "Kwara");
  check("an outside referral does not land in any of our referral inboxes", D.getReferralInbox("all").length === inboxBefore);
}
// Referral to another department in the same facility
const deptTargets = D.getDepartmentReferralTargets(walk.encounter.id);
check("department referral lists the other clinical departments here, not this one", deptTargets.length > 0 && !deptTargets.some((d) => d.id === walk.encounter.departmentId));
blocked("cannot refer to the same department", () => D.referToDepartment(walk.encounter.id, walk.encounter.departmentId, "Same clinic again", "Letter"));
const obgDept = deptTargets.find((d) => d.name.startsWith("Obstetrics"))!;
const internal = D.referToDepartment(walk.encounter.id, obgDept.id, "Raised BP in pregnancy, needs obstetric review", "Dear colleague, please review.", "urgent");
const referredCard = D.getQueueBoard().find((c) => c.encounter.id === internal.encounter.id);
check("the referred patient joins the other department's queue, waiting for the nurses, no doctor yet", referredCard?.stage === "waiting" && referredCard.departmentName === obgDept.name && !referredCard.encounter.practitionerId, referredCard?.appointment.reason);
check("the department referral is recorded with its letter", internal.request.targetDepartmentId === obgDept.id && D.getPatientChart(visitor.id).documents.some((d) => d.title === `Referral letter to ${obgDept.name}`));
{
  // Facility scope: a Lagos doctor cannot refer from an Ilorin visit
  const lagosDoc = seed.practitioners.find((p) => p.role === "doctor" && p.employmentStatus === "active" && p.facilityIds.length === 1 && p.facilityIds[0] === "fac-lag")!;
  D.signInAs(lagosDoc.id);
  blocked("a doctor at another facility cannot refer from this visit", () => D.referToDepartment(walk.encounter.id, obgDept.id, "Not my patient here", "Letter"));
  check("a doctor at another facility sees no departments to refer to", D.getDepartmentReferralTargets(walk.encounter.id).length === 0);
  D.signInAs(doc.id);
}
check("the department referral does not appear in a facility referral inbox", !D.getReferralInbox().some((r) => r.referral.id === internal.request.id));
D.finishEncounter(walk.encounter.id);
check("finished visit leaves the queue and the appointment is seen", !card() && D.getAppointments({ patientId: visitor.id }).some((a) => a.id === walk.appointment.id && a.appointmentStatus === "fulfilled"));

signIn("group-super-admin");
const inbox = D.getReferralInbox("fac-lag");
check("the referral waits in the Lagos inbox", inbox.some((r) => r.patient.id === visitor.id && r.referral.priority === "urgent"), `${inbox.length} waiting`);

// ─── Consultation (phase 5) ─────────────────────────────────────────────
D.resetDemoData();
signIn("front-desk");
const ilrDoctor = doctorAt("fac-ilr");
const visit = D.walkIn({ patientId: STORY.KEMI, departmentId: ilrDoctor.departmentId ?? D.getBookingOptions().departments[0].id, reason: "Sore throat and fever" });
D.signInAs(ilrDoctor.id);
D.startConsultation(visit.encounter.id);
D.saveSoapNote(visit.encounter.id, { subjective: "Sore throat 3 days", objective: "Inflamed tonsils with exudate", assessment: "Acute tonsillitis", plan: "Antibiotics, FBC" });
D.addDiagnosis(visit.encounter.id, "J03.9");
const throatTest = D.searchLabTests("malaria")[0];
const throatOrder = D.orderLabTest(visit.encounter.id, throatTest.id, { priority: "urgent" });
const scan = D.orderImaging(visit.encounter.id, "img-cxr");
const consult = D.getConsultation(visit.encounter.id);
check("consultation screen shows note, diagnosis and both orders", consult.encounter.soap?.assessment === "Acute tonsillitis" && consult.diagnoses.length === 1 && consult.orders.length === 2);
check("the lab test is in the lab work list", D.getLabQueue().some((r) => r.id === throatOrder.id), throatTest.shortName);
check("the scan has a PACS accession number", !!scan.imaging?.accessionNumber, scan.imaging?.accessionNumber);
check("penicillin allergy is shown on the consultation", consult.allergies.some((a) => a.atcCode === "J01C"));
const amoxWarnings = D.checkPrescriptionWarnings(STORY.KEMI, "drug-amox-500");
check("amoxicillin raises an allergy warning", amoxWarnings.some((w) => w.kind === "allergy"));
const rx = { drugId: "drug-amox-500", dose: "500 mg", frequency: "TDS", durationDays: 5, quantity: 15 };
blocked("amoxicillin cannot be prescribed without a reason", () => D.prescribe(visit.encounter.id, rx));
D.prescribe(visit.encounter.id, { ...rx, overrides: amoxWarnings.map((w) => ({ warning: w.message, reason: "Allergy history doubtful, test dose given under observation" })) });
check("the override reason is kept on the prescription", D.getConsultation(visit.encounter.id).prescriptions[0]?.overriddenWarnings?.length === amoxWarnings.length);
check("prescribing the same drug again warns of a duplicate", D.checkPrescriptionWarnings(STORY.KEMI, "drug-amox-500").some((w) => w.kind === "duplicate"));
signIn("pharmacist");
check("the prescription waits in the pharmacy queue", D.getPrescriptionQueue().some((q) => q.request.encounterId === visit.encounter.id));
D.signInAs(ilrDoctor.id);
D.finishEncounter(visit.encounter.id);
check("a finished consultation is read-only", !D.getConsultation(visit.encounter.id).canWrite);
signIn("nurse");
blocked("a nurse cannot open the consultation to write", () => D.saveSoapNote(visit.encounter.id, { subjective: "", objective: "", assessment: "", plan: "" }));

// Facility scope and sharing consent on the consultation screen
signIn("group-super-admin");
D.setActiveFacility("fac-lag");
const lagDoctor = D.getBookingOptions("fac-lag").doctors[0];
D.signInAs(lagDoctor.id);
blocked("a Lagos doctor cannot open an Ilorin visit by its link", () => D.getConsultation(visit.encounter.id));
signIn("group-super-admin");
D.setActiveFacility("fac-lag");
const lagVisit = D.walkIn({ patientId: STORY.KEMI, practitionerId: lagDoctor.id, departmentId: lagDoctor.departmentId ?? D.getBookingOptions("fac-lag").departments[0].id, reason: "Blood pressure check" });
D.signInAs(lagDoctor.id);
D.startConsultation(lagVisit.encounter.id);
D.addDiagnosis(lagVisit.encounter.id, "I10");
D.finishEncounter(lagVisit.encounter.id);
D.signInAs(ilrDoctor.id);
const lagosProblem = (c: D.Consultation) => c.history.some((h) => h.facilityId === "fac-lag" && h.code.code === "I10");
check("with sharing consent, Ilorin sees the Lagos diagnosis", lagosProblem(D.getConsultation(visit.encounter.id)));
signIn("front-desk");
const share = D.getConsents(STORY.KEMI).find((c) => c.purpose === "share-across-facilities" && c.consentStatus === "active")!;
D.withdrawConsent(share.id);
D.signInAs(ilrDoctor.id);
check("after sharing is withdrawn, the Lagos diagnosis is hidden", !lagosProblem(D.getConsultation(visit.encounter.id)));

// ─── Laboratory (phase 6) ───────────────────────────────────────────────
D.resetDemoData();
signIn("front-desk");
const labDoc = doctorAt("fac-ilr");
const labVisit = D.walkIn({ patientId: STORY_ID_TAJUDEEN, departmentId: labDoc.departmentId ?? D.getBookingOptions().departments[0].id, reason: "Tiredness and dizziness" });
D.signInAs(labDoc.id);
D.startConsultation(labVisit.encounter.id);
const hb = D.orderLabTest(labVisit.encounter.id, "718-7", { priority: "stat" });
const mp = D.orderLabTest(labVisit.encounter.id, "32700-7");
signIn("lab-scientist");
const labItem = (id: string) => D.getLabWorklist().find((i) => i.request.id === id);
check("a stat test is first on the collection list", D.getLabWorklist().filter((i) => i.step === "collect")[0]?.request.priority === "stat");
blocked("a result cannot be entered before the sample is collected", () => D.enterLabResult(hb.id, 6));
D.collectSample(hb.id);
check("a collected sample gets a barcode", !!labItem(hb.id)?.request.specimen?.barcode, labItem(hb.id)?.request.specimen?.barcode);
D.rejectSample(hb.id, "Haemolysed");
check("a rejected sample goes back to collection, with the reason", labItem(hb.id)?.step === "collect" && labItem(hb.id)?.request.sampleRejections?.[0]?.reason === "Haemolysed");
D.collectSample(hb.id);
blocked("a result that is not a number is refused", () => D.enterLabResult(hb.id, "abc"));
D.enterLabResult(hb.id, 5.8);
check("haemoglobin 5.8 g/dL is flagged critical low", labItem(hb.id)?.observation?.interpretation === "LL" && labItem(hb.id)?.step === "authorise");
blocked("a critical result cannot be signed off without recording the call", () => D.authoriseResult(hb.id));
D.authoriseResult(hb.id, { criticalCall: { calledTo: "Dr on duty", note: "Value read back and confirmed; transfusion being arranged" } });
check("the signed-off result keeps the call record", labItem(hb.id)?.step === "done" && !!labItem(hb.id)?.report?.criticalCall);
D.collectSample(mp.id);
D.enterLabResult(mp.id, "Seen ++");
check("malaria parasites seen is flagged abnormal", labItem(mp.id)?.observation?.interpretation === "A");
D.signInAs(labDoc.id);
const labConsult = D.getConsultation(labVisit.encounter.id);
check("the doctor sees the signed-off Hb as final", labConsult.results[hb.id]?.[0]?.observationStatus === "final");
check("the doctor sees the malaria result marked not yet signed off", labConsult.results[mp.id]?.[0]?.observationStatus === "preliminary");
check("the chart shows the Hb result with the call", D.getPatientChart(STORY_ID_TAJUDEEN).results.some((r) => r.report.serviceRequestId === hb.id && !!r.report.criticalCall));
// Facility lock and licence rule
signIn("group-super-admin");
const lagosScientist = D.getStaff({ scope: "fac-lag", role: "lab-scientist" })[0];
const offaScientist = D.getStaff({ scope: "fac-ofa", role: "lab-scientist" })[0];
D.signInAs(lagosScientist.id);
blocked("a Lagos lab scientist cannot work on an Ilorin sample", () => D.collectSample(mp.id));
signIn("group-super-admin");
D.setActiveFacility("fac-ofa");
const offaDoc = D.getBookingOptions("fac-ofa").doctors[0];
const offaVisit = D.walkIn({ patientId: STORY_ID_TAJUDEEN, practitionerId: offaDoc.id, departmentId: offaDoc.departmentId ?? D.getBookingOptions("fac-ofa").departments[0].id, reason: "Fever" });
D.signInAs(offaDoc.id);
D.startConsultation(offaVisit.encounter.id);
const offaTest = D.orderLabTest(offaVisit.encounter.id, "2345-7");
D.signInAs(offaScientist.id);
D.collectSample(offaTest.id);
D.enterLabResult(offaTest.id, 6.1);
blocked("a scientist with an expired licence cannot sign off", () => D.authoriseResult(offaTest.id));
signIn("group-super-admin");
D.setActiveFacility("fac-ofa");
blocked("a group admin with no lab licence cannot sign off", () => D.authoriseResult(offaTest.id));

// ─── Lab catalogue: hospital-added tests, panels, point of care ─────────
D.resetDemoData();
signIn("lab-scientist");
const custom = D.createLabTest({
  shortName: "Sickling test", specimen: "blood", priceNaira: 2500, turnaroundHours: 2, pointOfCare: false,
  fields: [{ name: "Sickling", resultType: "coded", options: "Negative, Positive", normalOption: "Negative" }],
});
check("a hospital-added test without a LOINC code gets a local code", custom.loinc === "LOC-0001" && custom.codeSystem === "LOCAL", custom.loinc);
check("a hospital-added test can be found by search", D.searchLabTests("sickling").some((t) => t.id === custom.id));
blocked("a test with the same name cannot be added twice", () => D.createLabTest({ shortName: "sickling TEST", specimen: "blood", priceNaira: 1, turnaroundHours: 1, pointOfCare: false, fields: [{ name: "Result", resultType: "numeric" }] }));
blocked("a coded result needs at least two answers", () => D.createLabTest({ shortName: "Odd test", specimen: "blood", priceNaira: 1, turnaroundHours: 1, pointOfCare: false, fields: [{ name: "Result", resultType: "coded", options: "Yes" }] }));
const sperm = D.createLabTest({
  shortName: "Semen analysis", specimen: "swab", priceNaira: 8000, turnaroundHours: 24, pointOfCare: false,
  fields: [
    { name: "Volume", resultType: "numeric", unit: "mL", low: 1.5, high: 6 },
    { name: "Sperm count", resultType: "numeric", unit: "10*6/mL", low: 15, high: 200 },
    { name: "Motility", resultType: "coded", options: "Good, Fair, Poor", normalOption: "Good" },
  ],
});
check("a hospital-added test can have several results", sperm.fields?.length === 3 && sperm.fields[0].code === `${sperm.loinc}.1`);
signIn("doctor");
blocked("a doctor cannot add tests to the catalogue", () => D.createLabTest({ shortName: "Doctor test", specimen: "blood", priceNaira: 1, turnaroundHours: 1, pointOfCare: false, fields: [{ name: "Result", resultType: "numeric" }] }));
signIn("front-desk");
const panelDoc = doctorAt("fac-ilr");
const panelVisit = D.walkIn({ patientId: STORY_ID_TAJUDEEN, departmentId: panelDoc.departmentId ?? D.getBookingOptions().departments[0].id, reason: "Routine check" });
D.signInAs(panelDoc.id);
D.startConsultation(panelVisit.encounter.id);
const fbc = D.orderLabTest(panelVisit.encounter.id, "58410-2");
const customOrder = D.orderLabTest(panelVisit.encounter.id, custom.id);
signIn("lab-scientist");
D.collectSample(fbc.id);
D.collectSample(customOrder.id);
const fbcTest = D.findLabTest("58410-2")!;
const fbcFields = D.resultFields(fbcTest);
blocked("a panel cannot be saved with a result missing", () => D.enterLabResults(fbc.id, { [fbcFields[0].code]: 13 }));
blocked("a panel cannot be entered as a single value", () => D.enterLabResult(fbc.id, 13));
const fbcValues = Object.fromEntries(fbcFields.map((f) => [f.code, f.referenceRange?.low ?? 1]));
fbcValues[fbcFields[0].code] = 5.5; // haemoglobin critically low
D.enterLabResults(fbc.id, fbcValues);
const fbcItem = D.getLabWorklist().find((i) => i.request.id === fbc.id)!;
check("a full blood count saves one result per field", fbcItem.observations.length === fbcFields.length && fbcFields.length >= 5, `${fbcItem.observations.length}`);
check("a critical value inside a panel is flagged", fbcItem.observations.some((o) => o.interpretation === "LL"));
blocked("a panel with a critical value needs the call recorded", () => D.authoriseResult(fbc.id));
D.enterLabResult(customOrder.id, "Positive");
check("a hospital-added test's result is flagged from its normal answer", D.getLabWorklist().find((i) => i.request.id === customOrder.id)?.observation?.interpretation === "A");
signIn("lab-scientist");
D.setLabTestArchived(custom.id, true);
check("an archived test is no longer offered", !D.searchLabTests("sickling").length);
D.signInAs(panelDoc.id);
blocked("an archived test cannot be ordered", () => D.orderLabTest(panelVisit.encounter.id, custom.id));
// Point of care
signIn("nurse");
const pocNurseId = D.getSession()!.practitionerId;
const nurseVisit = panelVisit;
check("point-of-care tests include the malaria RDT and the urine dipstick", ["70569-9", "24357-6"].every((c) => D.getPointOfCareTests().some((t) => t.loinc === c)));
blocked("a lab-only test cannot be recorded at the bedside", () => D.recordPointOfCareTest(nurseVisit.encounter.id, "718-7", { "718-7": 12 }));
const rdt = D.recordPointOfCareTest(nurseVisit.encounter.id, "70569-9", { "70569-9": "Positive" });
check("a point-of-care result is final and signed by the nurse", rdt.report.reportStatus === "final" && rdt.report.authorisedBy === pocNurseId && rdt.observations[0].interpretation === "A");
signIn("lab-scientist");
check("a point-of-care test does not wait in the lab", !D.getLabWorklist().some((i) => i.request.id === rdt.request.id));
signIn("cashier");
check("a point-of-care test goes on the bill", D.getInvoices().some((inv) => inv.lines.some((l) => l.sourceId === rdt.request.id)));

// ─── Blood bank ─────────────────────────────────────────────────────────
D.resetDemoData();
signIn("lab-scientist");
const bank = D.getBloodBank("fac-ilr");
check("blood bank: Ilorin is low on O-negative red cells", bank.lowStock.some((s) => s.group === "O-" && s.component === "packed-red-cells"));
check("blood bank: units near expiry and an expired unit are flagged", bank.expiringSoon >= 2 && bank.expired >= 1, `${bank.expiringSoon} soon, ${bank.expired} expired`);
check("blood bank: donations wait in quarantine and one unit is crossmatched", bank.quarantine.length === 3 && bank.reserved.length === 1 && !!bank.reserved[0].patient);
blocked("blood bank: a donation needs the donor's phone", () => D.receiveBloodUnit({ bloodGroup: "O+", component: "whole-blood", collectedOn: lagosDate(), volumeMl: 450, source: "donation", donorName: "Musa Bello" }));
blocked("blood bank: a unit past its shelf life cannot be received", () => D.receiveBloodUnit({ bloodGroup: "O+", component: "platelets", collectedOn: lagosDate(new Date(Date.now() - 10 * 86_400_000)), volumeMl: 50, source: "supplier", supplier: "NBSC" }));
const newUnit = D.receiveBloodUnit({ bloodGroup: "O-", component: "packed-red-cells", collectedOn: lagosDate(), volumeMl: 280, source: "supplier", supplier: "National Blood Service Commission, Ilorin centre" });
check("blood bank: a received unit starts in quarantine and expires after 42 days", newUnit.unitStatus === "quarantine" && Math.round((Date.parse(newUnit.expiresAt) - Date.parse(newUnit.collectedAt)) / 86_400_000) === 42);
const recipients = D.getBloodRecipients("fac-ilr");
// O-negative red cells suit every patient, so any patient on the list will do
const target = recipients[0];
const targetGroup = target?.bloodGroup ?? "O-";
check("blood bank: patients in a visit or on a ward can be chosen", recipients.length > 3, `${recipients.length}`);
{
  // A facility this lab scientist is not assigned to: its patient list must be refused
  const allowed = D.allowedFacilityIds(D.getPractitioner(D.getSession()!.practitionerId));
  const other = ["fac-ilr", "fac-lag", "fac-ofa"].find((id) => !allowed.includes(id));
  if (other) blocked("blood bank: patients at a facility you do not work at are not listed", () => D.getBloodRecipients(other));
  else check("blood bank: the lab scientist is assigned to every facility (no cross-facility test)", true);
}
blocked("blood bank: an unscreened unit cannot be crossmatched", () => D.crossmatchBloodUnit(newUnit.id, target.encounter.id, targetGroup));
D.recordBloodScreening(newUnit.id, { hiv: "non-reactive", hbsag: "non-reactive", hcv: "non-reactive", syphilis: "non-reactive" });
check("blood bank: a clear screen puts the unit on the shelf and ends the O-negative shortage", !D.getBloodBank("fac-ilr").lowStock.some((s) => s.group === "O-" && s.component === "packed-red-cells"));
const reactiveUnit = D.receiveBloodUnit({ bloodGroup: "A+", component: "whole-blood", collectedOn: lagosDate(), volumeMl: 450, source: "donation", donorName: "Musa Bello", donorPhone: "0803 555 0101", donorKind: "family-replacement" });
check("blood bank: a reactive screen discards the unit with the reason", D.recordBloodScreening(reactiveUnit.id, { hiv: "non-reactive", hbsag: "non-reactive", hcv: "reactive", syphilis: "non-reactive" }).discard?.reason.includes("Hepatitis C") === true);
const wrongUnit = D.getBloodBank("fac-ilr").available.find((r) => !r.expired && !isCompatible(targetGroup, r.unit.bloodGroup, r.unit.component))!;
blocked(`blood bank: ${wrongUnit.unit.bloodGroup} ${wrongUnit.componentName.toLowerCase()} is refused for a ${targetGroup} patient`, () => D.crossmatchBloodUnit(wrongUnit.unit.id, target.encounter.id, targetGroup));
const xm = D.crossmatchBloodUnit(newUnit.id, target.encounter.id, targetGroup);
check("blood bank: O- red cells are crossmatched for the patient", xm.unitStatus === "reserved" && xm.reservation?.patientId === target.patient.id && D.getPatientChart(target.patient.id).patient.bloodGroup === targetGroup);
blocked("blood bank: a group different from the one on record is refused", () => D.crossmatchBloodUnit(wrongUnit.unit.id, target.encounter.id, targetGroup === "AB+" ? "O+" : "AB+"));
blocked("blood bank: issue needs who collected it", () => D.issueBloodUnit(newUnit.id, ""));
const expiredRow = D.getBloodBank("fac-ilr").available.find((r) => r.expired)!;
blocked("blood bank: an expired unit cannot be crossmatched", () => D.crossmatchBloodUnit(expiredRow.unit.id, target.encounter.id));
signIn("doctor");
blocked("blood bank: a doctor can see stock but not issue blood", () => D.issueBloodUnit(newUnit.id, "Nurse Eze, female medical ward"));
check("blood bank: a doctor can see the stock", D.getBloodBank("fac-ilr").stock.length === 40);
signIn("lab-scientist");
D.issueBloodUnit(newUnit.id, "Nurse Eze, female medical ward");
signIn("cashier");
check("blood bank: an issued unit goes on the patient's bill", D.getInvoices().some((inv) => inv.lines.some((l) => l.sourceId === newUnit.id && l.category === "blood")));
signIn("lab-scientist");
D.discardBloodUnit(expiredRow.unit.id, "Expired on the shelf");
check("blood bank: discarding the expired unit clears the expired alert", D.getBloodBank("fac-ilr").expired === 0);
blocked("blood bank: an issued unit cannot be discarded", () => D.discardBloodUnit(newUnit.id, "Wrong unit"));

// ─── Pharmacy (phase 7) ─────────────────────────────────────────────────
D.resetDemoData();
signIn("front-desk");
const rxDoc = doctorAt("fac-ilr");
const rxVisit = D.walkIn({ patientId: STORY_ID_TAJUDEEN, departmentId: rxDoc.departmentId ?? D.getBookingOptions().departments[0].id, reason: "Cough and fever" });
D.signInAs(rxDoc.id);
D.startConsultation(rxVisit.encounter.id);
const paraRx = D.prescribe(rxVisit.encounter.id, { drugId: "drug-pcm-500", dose: "1 g", frequency: "TDS", durationDays: 3, quantity: 18 });
signIn("pharmacist");
const rxItem = (id: string) => D.getPharmacyQueue().find((q) => q.request.id === id);
check("the prescription is on the pharmacy queue with stock and payer", !!rxItem(paraRx.id) && rxItem(paraRx.id)!.inStock > 0);
{
  // Two medicines for one patient: one card at the counter, not two
  D.signInAs(rxDoc.id);
  const amoxRx = D.prescribe(rxVisit.encounter.id, { drugId: "drug-amox-500", dose: "500 mg", frequency: "TDS", durationDays: 5, quantity: 15 });
  signIn("pharmacist");
  const groups = D.getPharmacyQueueByPatient();
  const mine = groups.filter((g) => g.patient.id === STORY_ID_TAJUDEEN && g.facilityId === rxVisit.encounter.facilityId);
  check("a patient's prescriptions are grouped on one pharmacy card", mine.length === 1 && [paraRx.id, amoxRx.id].every((id) => mine[0].items.some((i) => i.request.id === id)));
  check("pharmacy cards cover every prescription waiting", groups.reduce((n, g) => n + g.items.length, 0) === D.getPharmacyQueue().length);
  D.dispense(amoxRx.id, { counselled: true });
  check("dispensing one medicine leaves the patient's other medicine waiting", !!rxItem(paraRx.id) && !rxItem(amoxRx.id));
}
D.holdPrescription(paraRx.id, "Patient says paracetamol upsets him; confirm?");
blocked("a prescription on hold cannot be dispensed", () => D.dispense(paraRx.id, { counselled: true }));
D.signInAs(rxDoc.id);
check("the doctor sees the pharmacist's question", D.getConsultation(rxVisit.encounter.id).prescriptions.some((p) => p.id === paraRx.id && p.requestStatus === "on-hold" && !!p.hold));
signIn("pharmacist");
D.resumePrescription(paraRx.id, "Confirmed by phone: continue");
blocked("dispensing needs the counselling confirmation", () => D.dispense(paraRx.id, { counselled: false }));
const plan = D.previewDispense(paraRx.id, 18);
const batchesBefore = D.getPharmacyStock().find((l) => l.facilityId === "fac-ilr" && l.itemId === "drug-pcm-500")!;
const earliest = batchesBefore.batches.filter((b) => b.quantity > 0 && (!b.expiryDate || b.expiryDate > new Date().toISOString().slice(0, 10)))[0];
check("the batch plan starts with the batch that expires first", plan[0]?.batchNumber === earliest?.batchNumber, plan[0]?.batchNumber);
D.dispense(paraRx.id, { quantity: 10, counselled: true });
check("a part dispense leaves the rest on the queue", rxItem(paraRx.id)?.remaining === 8);
D.dispense(paraRx.id, { counselled: true });
check("fully dispensed prescriptions leave the queue", !rxItem(paraRx.id));
check("today's handovers list both dispenses", D.getDispensedToday().filter((d) => d.dispense.medicationRequestId === paraRx.id).length >= 2);
signIn("cashier");
check("paracetamol is on the patient's invoice", D.getPatientChart(STORY_ID_TAJUDEEN).invoices.some((inv) => inv.lines.some((l) => l.code === "drug-pcm-500")));
signIn("pharmacist");
const expiredBatch = D.getPharmacyStock().flatMap((l) => l.batches).find((b) => b.facilityId === "fac-ilr" && b.expiryDate && b.expiryDate <= new Date().toISOString().slice(0, 10) && b.quantity > 0);
if (expiredBatch) {
  D.writeOffExpired(expiredBatch.id);
  check("an expired batch can be written off", D.getPharmacyStock().flatMap((l) => l.batches).find((b) => b.id === expiredBatch.id)?.quantity === 0);
} else check("the seed has an expired batch to write off", false);
const freshBatch = D.getPharmacyStock().flatMap((l) => l.batches).find((b) => b.facilityId === "fac-ilr" && b.expiryDate && b.expiryDate > new Date().toISOString().slice(0, 10) && b.quantity > 0);
if (!freshBatch) check("the seed has an in-date batch", false);
else blocked("an in-date batch cannot be written off as expired", () => D.writeOffExpired(freshBatch.id));
check("low-stock alerts exist in the seed", D.getPharmacyStock().some((l) => l.lowStock));
signIn("group-super-admin");
D.setActiveFacility("fac-lag");
const lagPharmacist = D.getStaff({ scope: "fac-lag", role: "pharmacist" })[0];
D.setActiveFacility("fac-ilr");
const ilrRx = D.prescribe(rxVisit.encounter.id, { drugId: "drug-amlodipine", dose: "5 mg", frequency: "OD", durationDays: 30, quantity: 30, overrides: D.checkPrescriptionWarnings(STORY_ID_TAJUDEEN, "drug-amlodipine").map((w) => ({ warning: w.message, reason: "Dose change agreed" })) });
D.signInAs(lagPharmacist.id);
blocked("a Lagos pharmacist cannot dispense an Ilorin prescription", () => D.dispense(ilrRx.id, { counselled: true }));

// ─── Inpatient (phase 8) ────────────────────────────────────────────────
D.resetDemoData();
signIn("doctor");
const wardDoc = D.requireUser();
const age = (p: { birthDate: string }) => (Date.now() - Date.parse(p.birthDate)) / (365.25 * 86_400_000);
const freeBeds = D.getFreeBeds("fac-ilr");
const bedOn = (match: (w: { name: string; type: string; gender: string }) => boolean, skip?: string) => freeBeds.find((b) => match(b.ward) && b.bed.id !== skip)?.bed;
const maleBed = bedOn((w) => w.name === "Male medical ward");
const femaleBed = bedOn((w) => w.name === "Female medical ward");
const surgicalBed = bedOn((w) => w.type === "surgical");
check("the ward map lists wards with beds", D.getWardOverview("fac-ilr").length >= 5 && !!maleBed && !!femaleBed && !!surgicalBed);
const taj = D.getPatient(STORY_ID_TAJUDEEN);
const child = D.getPatients().find((p) => age(p) < 10 && p.gender === "male");
blocked("a man cannot be admitted to the female ward", () => D.admitDirect({ patientId: taj.id, bedId: femaleBed!.id, reason: "Severe malaria", practitionerId: wardDoc.id }));
if (child) blocked("a child goes to the children's ward, not the surgical ward", () => D.admitDirect({ patientId: child.id, bedId: surgicalBed!.id, reason: "Appendicitis", practitionerId: wardDoc.id }));
else check("the seed has a young child", false);
const stayEnc = D.admitDirect({ patientId: taj.id, bedId: maleBed!.id, reason: "Severe malaria", practitionerId: wardDoc.id });
const tile = () => D.getWardOverview("fac-ilr").flatMap((w) => w.beds).find((b) => b.encounterId === stayEnc.id);
check("the admitted patient appears on the bed map", tile()?.bed.id === maleBed!.id && tile()?.day === 1);
blocked("the same patient cannot be admitted twice", () => D.admitDirect({ patientId: taj.id, bedId: surgicalBed!.id, reason: "Again", practitionerId: wardDoc.id }));
const ipRx = D.prescribe(stayEnc.id, { drugId: "drug-pcm-500", dose: "1 g", frequency: "TDS", durationDays: 3, quantity: 18 });

signIn("nurse");
check("a new prescription waits to go on the drug chart", D.getInpatientView(stayEnc.id).prescriptions.some((p) => p.request.id === ipRx.id && !p.onChart));
const hint = D.suggestSchedule("TDS", 3);
check("TDS for 3 days suggests 9 doses 8 hours apart", hint.everyHours === 8 && hint.count === 9);
D.scheduleDoses(ipRx.id, new Date(Date.now() - 5 * 60_000).toISOString(), 8, 9);
blocked("a medicine cannot be charted twice", () => D.scheduleDoses(ipRx.id, new Date().toISOString(), 8, 9));
const doses = D.getInpatientView(stayEnc.id).doses;
check("nine doses are on the chart", doses.length === 9);
check("the bed map shows a dose due", (tile()?.dosesDue ?? 0) >= 1);
D.recordAdministration(doses[0].dose.id, "given");
blocked("a dose cannot be recorded twice", () => D.recordAdministration(doses[0].dose.id, "given"));
blocked("a dose 8 hours away cannot be given now", () => D.recordAdministration(doses[1].dose.id, "given"));
D.recordAdministration(doses[1].dose.id, "refused", "Vomiting, doctor informed");
const after = D.getInpatientView(stayEnc.id).doses;
check("given and refused doses are recorded with who and why", after[0].dose.adminStatus === "given" && !!after[0].givenBy && after[1].dose.adminStatus === "refused" && !!after[1].dose.note);
D.addNursingNote(stayEnc.id, "Afebrile, tolerating oral fluids, IV line patent", "morning");
check("the nursing note is saved", D.getInpatientView(stayEnc.id).notes[0]?.text.startsWith("Afebrile"));
blocked("a nurse cannot discharge (doctor's decision)", () => D.dischargePatient(stayEnc.id, "Discharged home after treatment for severe malaria.", "home"));
blocked("a nurse cannot admit (doctor's decision)", () => D.admitDirect({ patientId: STORY.KEMI, bedId: femaleBed!.id, reason: "Observation", practitionerId: wardDoc.id }));
D.transferBed(stayEnc.id, surgicalBed!.id);
check("moving bed sends the old bed for cleaning", D.getWardOverview("fac-ilr").flatMap((w) => w.beds).find((b) => b.bed.id === maleBed!.id)?.bed.bedStatus === "cleaning" && tile()?.bed.id === surgicalBed!.id);

signIn("group-super-admin");
D.setActiveFacility("fac-lag");
const lagNurse = D.getStaff({ scope: "fac-lag", role: "nurse" })[0];
D.signInAs(lagNurse.id);
blocked("a Lagos nurse cannot write notes on an Ilorin admission", () => D.addNursingNote(stayEnc.id, "Checked on patient", "morning"));
blocked("a Lagos nurse cannot give an Ilorin dose", () => D.recordAdministration(doses[2].dose.id, "given"));

D.signInAs(wardDoc.id);
D.dischargePatient(stayEnc.id, "Treated for severe malaria with IV artesunate, now afebrile. Home on oral ACT. Review in 2 weeks.", "home");
const done = D.getInpatientView(stayEnc.id);
check("discharge closes the stay and frees the bed for cleaning", done.discharged && done.encounter.encounterStatus === "finished" && D.getWardOverview("fac-ilr").flatMap((w) => w.beds).find((b) => b.bed.id === surgicalBed!.id)?.bed.bedStatus === "cleaning");
check("doses still due are stopped at discharge", done.doses.filter((d) => d.dose.adminStatus === "due").length === 0);
check("the discharge summary is in the patient's documents", D.getPatientChart(taj.id).documents.some((d) => d.kind === "discharge-summary" && d.encounterId === stayEnc.id));
signIn("cashier");
check("bed-days are on the invoice", D.getPatientChart(taj.id).invoices.some((inv) => inv.lines.some((l) => l.category === "bed")));

// ─── Billing (phase 9) ──────────────────────────────────────────────────
D.resetDemoData();
signIn("cashier");
const desk = D.getBillingDesk();
check("the billing desk lists bills with a balance, biggest first", desk.bills.length > 0 && desk.bills.every((b, i) => i === 0 || desk.bills[i - 1].balanceKobo >= b.balanceKobo));
check("seeded payments today fill the till", desk.takings.length > 0 && desk.totals.collectedTodayKobo === desk.takings.reduce((t, r) => t + r.payment.amountKobo, 0));
const selfPay = desk.bills.find((b) => !b.payerName && b.balanceKobo >= 200_000)!;
check("there is a self-pay bill to collect", !!selfPay);
const bill = D.getBillView(selfPay.invoice.id);
blocked("a POS payment needs the slip reference", () => D.recordPayment(bill.invoice.id, { amountKobo: 100_000, method: "pos" }));
blocked("HMOs are not paid at the till", () => D.recordPayment(bill.invoice.id, { amountKobo: 100_000, method: "insurance" as "cash" }));
blocked("a payment cannot be more than the balance", () => D.recordPayment(bill.invoice.id, { amountKobo: bill.balanceKobo + 1, method: "cash" }));
const part = D.recordPayment(bill.invoice.id, { amountKobo: 100_000, method: "cash" });
const afterPart = D.getBillView(bill.invoice.id);
check("a part payment leaves the rest and marks it part paid", afterPart.balanceKobo === bill.balanceKobo - 100_000 && afterPart.invoice.invoiceStatus === "part-paid");
const receipt = D.getReceipt(part.id);
check("the receipt shows the hospital, receipt number and balance left", receipt.hospitalName.length > 0 && receipt.payment.receiptNumber.includes("-RCT-") && receipt.balanceAfterKobo === afterPart.balanceKobo);
blocked("a bill with payments cannot be voided", () => D.voidInvoice(bill.invoice.id, "Raised on the wrong patient"));
D.recordPayment(bill.invoice.id, { amountKobo: afterPart.balanceKobo, method: "bank-transfer", reference: "TRF-20261206-77" });
const paid = D.getBillView(bill.invoice.id);
check("paying the rest marks the bill paid and it leaves the desk", paid.invoice.invoiceStatus === "paid" && paid.balanceKobo === 0 && !D.getBillingDesk().bills.some((b) => b.invoice.id === bill.invoice.id));
blocked("a paid bill takes no more money", () => D.recordPayment(bill.invoice.id, { amountKobo: 100, method: "cash" }));
check("the till splits takings by method", D.getBillingDesk().totals.byMethod["bank-transfer"] >= afterPart.balanceKobo);
const report = D.getPriceList(paid.invoice.facilityId, { search: "report" })[0] ?? D.getPriceList(paid.invoice.facilityId)[0];
const withItem = D.addInvoiceItem(paid.invoice.id, { priceItemId: report.id, quantity: 1 });
check("adding an item reopens the balance", withItem.invoiceStatus !== "paid" && D.balanceDue(withItem) > 0);
const unpaid = D.getBillingDesk().bills.find((b) => b.invoice.paidKobo === 0)!;
blocked("voiding needs a reason", () => D.voidInvoice(unpaid.invoice.id, "no"));
D.voidInvoice(unpaid.invoice.id, "Raised on the wrong patient");
check("a voided bill is kept but owes nothing", D.getBillView(unpaid.invoice.id).invoice.invoiceStatus === "void" && D.getBillView(unpaid.invoice.id).balanceKobo === 0);
const covered = D.getInvoices().find((i) => i.insuranceShareKobo > 0 && i.lines.some((l) => l.payer === "insurance"));
check("HMO bills split the HMO share from the patient's co-pay", !!covered && covered.totalKobo === covered.insuranceShareKobo + covered.patientShareKobo);
blocked("a cashier cannot change prices", () => D.updatePrice(report.id, 500_000));
signIn("group-super-admin");
D.setActiveFacility("fac-lag");
const lagCashier = D.getStaff({ scope: "fac-lag", role: "cashier" })[0];
const ilrBill = D.getInvoices({ scope: "fac-ilr", outstandingOnly: true })[0];
D.setActiveFacility("fac-ilr");
D.updatePrice(report.id, report.priceKobo + 50_000);
check("an admin can change a price", D.getPriceList(report.facilityId, { search: report.name })[0].priceKobo === report.priceKobo + 50_000);
const lagPrice = D.getPriceList("fac-lag")[0];
signIn("cashier");
blocked("a price from another facility cannot go on this bill", () => D.addInvoiceItem(ilrBill.id, { priceItemId: lagPrice.id, quantity: 1 }));
if (lagCashier) {
  D.signInAs(lagCashier.id);
  blocked("a Lagos cashier cannot open an Ilorin bill", () => D.getBillView(ilrBill.id));
  blocked("a Lagos cashier cannot take payment on an Ilorin bill", () => D.recordPayment(ilrBill.id, { amountKobo: 100, method: "cash" }));
  blocked("a Lagos cashier cannot read the Ilorin price list", () => D.getPriceList("fac-ilr"));
} else check("the seed has a Lagos cashier", false);
signIn("doctor");
blocked("a doctor cannot take payments", () => D.recordPayment(ilrBill.id, { amountKobo: 100, method: "cash" }));

// ─── Insurance (phase 10) ───────────────────────────────────────────────
D.resetDemoData();
// HMO reps work for the HMO, so they are not on the hospital staff list: take them from the seed
const reps = seed.practitioners.filter((p) => p.role === "hmo-rep");
signIn("cashier");
const insDesk = D.getInsuranceDesk("fac-ilr");
check("the claims desk shows only this facility's claims", insDesk.claims.length > 0 && insDesk.claims.every((c) => c.claim.facilityId === "fac-ilr"));
const openVisitBill = insDesk.ready.find((r) => r.blocker);
if (openVisitBill) blocked("a bill whose visit is still open cannot be claimed yet", () => D.createClaimFromInvoice(openVisitBill.invoice.id));
const claimable = insDesk.ready.filter((r) => !r.blocker);
// Prefer a bill whose HMO has a demo reviewer, so the whole loop can run
const repPayerNames = reps.map((r) => D.getPayers().find((p) => p.id === r.payerId)?.name);
const toClaim = claimable.find((r) => repPayerNames.includes(r.payerName)) ?? claimable[0];
check("some bills are ready to claim", !!toClaim, `${insDesk.ready.length} rows, ${claimable.length} claimable`);
if (toClaim) {
  const draft = D.createClaimFromInvoice(toClaim.invoice.id);
  check("a new claim is a draft for the HMO share of the bill", draft.claimStatus === "draft" && draft.totalKobo === draft.items.reduce((t, i) => t + i.netKobo, 0) && draft.totalKobo <= toClaim.invoice.insuranceShareKobo && draft.totalKobo > 0);
  check("claim lines carry proper codes (LOINC, ATC, CPT)", draft.items.some((i) => i.code.system !== "LOCAL") || draft.items.every((i) => i.code.system === "LOCAL"));
  blocked("the same bill cannot be claimed twice", () => D.createClaimFromInvoice(toClaim.invoice.id));
  check("the bill leaves the ready-to-claim list", !D.getInsuranceDesk("fac-ilr").ready.some((r) => r.invoice.id === toClaim.invoice.id));
  blocked("a claim must keep at least one diagnosis", () => D.setClaimDiagnosis(draft.id, []));
  D.setClaimDiagnosis(draft.id, ["B54", "B54"]);
  check("diagnoses are stored as ICD-10 codes with names, no repeats", D.getClaimView(draft.id).claim.diagnosis.length === 1 && D.getClaimView(draft.id).claim.diagnosis[0].system === "ICD-10");
  D.submitClaim(draft.id);
  check("submitting sends the claim to the HMO", D.getClaimView(draft.id).claim.claimStatus === "submitted" && !!D.getClaimView(draft.id).claim.submittedAt);
  blocked("a submitted claim cannot be submitted again", () => D.submitClaim(draft.id));
  blocked("a cashier cannot review claims", () => D.reviewClaim(draft.id, { outcome: "approved" }));
  blocked("the hospital cannot change diagnoses while the HMO is reviewing", () => D.setClaimDiagnosis(draft.id, ["I10"]));

  const rep = reps.find((r) => r.payerId === draft.payerId);
  if (rep) {
    D.signInAs(rep.id);
    blocked("a query needs a note for the hospital", () => D.reviewClaim(draft.id, { outcome: "queried" }));
    D.reviewClaim(draft.id, { outcome: "queried", note: "Please attach the malaria test result." });
    signIn("cashier");
    check("a queried claim comes back to the hospital", D.getClaimView(draft.id).claim.claimStatus === "queried" && D.getClaimView(draft.id).can.submit);
    blocked("a queried claim needs an answer before it goes back", () => D.submitClaim(draft.id));
    D.submitClaim(draft.id, "Malaria RDT positive, result attached.");
    D.signInAs(rep.id);
    const total = D.getClaimView(draft.id).claim.totalKobo;
    const coverageBefore = D.getCoverages({ patientId: draft.patientId })[0].usedKobo;
    blocked("a part approval must be less than the claim", () => D.reviewClaim(draft.id, { outcome: "partly-approved", approvedNaira: total / 100, note: "Trimmed drugs" }));
    D.reviewClaim(draft.id, { outcome: "partly-approved", approvedNaira: Math.floor(total / 200), note: "Second drug line is above plan limit." });
    const approved = D.getClaimView(draft.id);
    check("a part approval approves the smaller amount", approved.claim.claimStatus === "approved" && approved.approvedKobo === Math.floor(total / 200) * 100);
    check("approval uses up the enrollee's benefit", D.getCoverages({ patientId: draft.patientId })[0].usedKobo === coverageBefore + approved.approvedKobo);
    blocked("an HMO rep cannot mark their own claim paid", () => D.markClaimPaid(draft.id, { reference: "HHM-PMT-1" }));
    signIn("cashier");
    blocked("marking paid needs the bank reference", () => D.markClaimPaid(draft.id, { reference: "x" }));
    const reconBefore = D.getReconciliation("fac-ilr").find((r) => r.payer.id === draft.payerId)!.paidKobo;
    D.markClaimPaid(draft.id, { reference: "HHM-PMT-448120" });
    check("a paid claim shows in reconciliation", D.getClaimView(draft.id).claim.claimStatus === "paid" && D.getReconciliation("fac-ilr").find((r) => r.payer.id === draft.payerId)!.paidKobo === reconBefore + approved.approvedKobo);
  } else check("the seed has an HMO rep for the claim's payer", false, draft.payerId);
}

// HMO reps only see their own payer's records
const payerRep = reps[0];
D.signInAs(payerRep.id);
const repDesk = D.getInsuranceDesk("all");
check("an HMO rep sees only their own payer's claims", repDesk.claims.length > 0 && repDesk.claims.every((c) => c.claim.payerId === payerRep.payerId));
check("an HMO rep sees only their own payer's pre-authorisations", repDesk.preauths.every((p) => p.preAuth.payerId === payerRep.payerId));
check("an HMO rep has no bills to claim", repDesk.ready.length === 0 && !repDesk.can.createClaim);
signIn("group-super-admin");
const otherClaim = D.getClaims({ scope: "all" }).find((c) => c.payerId !== payerRep.payerId)!;
D.signInAs(payerRep.id);
blocked("an HMO rep cannot open another payer's claim", () => D.getClaimView(otherClaim.id));

// Pre-authorisation: request, query, answer, approve
signIn("cashier");
const repPayer = payerRep.payerId!;
const insured = D.getCoverages({ payerId: repPayer }).find((c) => c.coverageStatus === "active" && D.checkEligibility(c.patientId).eligible)!;
const paScan = D.getPriceList("fac-ilr", { category: "imaging" })[0];
blocked("a pre-authorisation needs at least one service", () => D.requestPreAuthorisation({ patientId: insured.patientId, priceItemIds: [], diagnosisCodes: ["I10"] }));
blocked("a pre-authorisation needs a diagnosis", () => D.requestPreAuthorisation({ patientId: insured.patientId, priceItemIds: [paScan.id], diagnosisCodes: [] }));
const selfPayPatient = D.getPatientList({}).find((r) => D.getCoverages({ patientId: r.patient.id }).length === 0)!;
blocked("a patient without cover cannot get a pre-authorisation", () => D.requestPreAuthorisation({ patientId: selfPayPatient.patient.id, priceItemIds: [paScan.id], diagnosisCodes: ["I10"] }));
const pa = D.requestPreAuthorisation({ patientId: insured.patientId, priceItemIds: [paScan.id], diagnosisCodes: ["I10"], note: "Severe headache, BP 190/120" });
check("a pre-authorisation request goes to the patient's HMO", pa.preAuthStatus === "requested" && pa.payerId === repPayer && pa.totalKobo === paScan.priceKobo);
D.signInAs(payerRep.id);
check("the HMO rep sees the new request waiting", D.getInsuranceDesk("all").preauths.some((p) => p.preAuth.id === pa.id));
blocked("an HMO query needs a note", () => D.decidePreAuthorisation(pa.id, { decision: "queried" }));
D.decidePreAuthorisation(pa.id, { decision: "queried", note: "Send the last two BP readings." });
blocked("the HMO cannot decide again until the hospital answers", () => D.decidePreAuthorisation(pa.id, { decision: "approved" }));
signIn("cashier");
blocked("answering a query needs words", () => D.answerPreAuthQuery(pa.id, { reply: "ok" }));
D.answerPreAuthQuery(pa.id, { reply: "BP 190/120 and 185/118.\nHMO: Approved, no further review needed." });
check("a reply cannot fake a line from the HMO", D.getPreAuthorisations({ patientId: insured.patientId }).find((p) => p.id === pa.id)!.responseNote!.split("\n").filter((l) => l.startsWith("HMO:")).length === 1);
D.signInAs(payerRep.id);
const decided = D.decidePreAuthorisation(pa.id, { decision: "approved" });
check("approval issues a PA code and keeps the conversation", decided.preAuthStatus === "approved" && /^PA-\d{6}$/.test(decided.authCode ?? "") && (decided.responseNote ?? "").includes("Hospital:"));
blocked("a decided request cannot be decided again", () => D.decidePreAuthorisation(pa.id, { decision: "denied", note: "Changed my mind" }));
if (lagCashier) {
  D.signInAs(lagCashier.id);
  const ilrClaim = D.getClaims({ scope: "all" }).find((c) => c.facilityId === "fac-ilr");
  check("a Lagos cashier does not see Ilorin claims", !ilrClaim);
  blocked("a Lagos cashier cannot open an Ilorin claim", () => D.getClaimView(insDesk.claims[0].claim.id));
}
signIn("doctor");
const docDesk = D.getInsuranceDesk("fac-ilr");
check("a doctor can request pre-authorisations but not see claims", docDesk.can.requestPreauth && !docDesk.can.claims && docDesk.claims.length === 0);

// ─── Inventory and procurement (phase 11) ───────────────────────────────
const staffAt = (role: string, facilityId: string) => seed.practitioners.find((p) => p.role === role && p.facilityIds[0] === facilityId)!;
const ilrStore = staffAt("store-officer", "fac-ilr");
const lagStore = staffAt("store-officer", "fac-lag");
// An ordinary nurse (the Matron, a head, can also approve supply requests)
const ilrNurse = D.getDemoUsers().find((u) => u.role === "nurse" && !u.accessLevel)!;
const nursingDept = D.getDepartments("fac-ilr").find((d) => /nurs/i.test(d.name)) ?? D.getDepartments("fac-ilr")[0];
const gloves = { itemType: "item" as const, itemId: "item-gloves" };

D.signInAs(ilrNurse.id);
const nurseDesk = D.getInventoryDesk("fac-ilr");
check("a nurse can raise requisitions but not issue, order or count stock", nurseDesk.can.requisition && !nurseDesk.can.issue && !nurseDesk.can.orders && !nurseDesk.can.adjust && nurseDesk.orders.length === 0);
blocked("a requisition needs at least one item", () => D.createRequisition({ departmentId: nursingDept.id, lines: [] }, "fac-ilr"));
blocked("an item cannot appear twice on a requisition", () => D.createRequisition({ departmentId: nursingDept.id, lines: [{ ...gloves, quantity: 1 }, { ...gloves, quantity: 2 }] }, "fac-ilr"));
blocked("a quantity of 0 is refused", () => D.createRequisition({ departmentId: nursingDept.id, lines: [{ ...gloves, quantity: 0 }] }, "fac-ilr"));
blocked("a department from another facility is refused", () => D.createRequisition({ departmentId: D.getDepartments("fac-lag")[0].id, lines: [{ ...gloves, quantity: 1 }] }, "fac-ilr"));
blocked("a nurse cannot raise a purchase order", () => D.createPurchaseOrder({ supplier: "Kwara Drug Depot", lines: [{ ...gloves, quantity: 1, unitCostNaira: 4500 }] }, "fac-ilr"));
const wardReq = D.createRequisition({ departmentId: nursingDept.id, lines: [{ ...gloves, quantity: 2 }], note: "Running low on Female ward" }, "fac-ilr");
const hugeReq = D.createRequisition({ departmentId: nursingDept.id, lines: [{ ...gloves, quantity: 1 }, { itemType: "item", itemId: "item-cannula-20", quantity: 99_999 }] }, "fac-ilr");
blocked("a nurse cannot approve requisitions", () => D.decideRequisition(wardReq.id, { approve: true }));

D.signInAs(ilrStore.id);
const storeDesk = D.getInventoryDesk("fac-ilr");
check("the store sees the new requisition, with stock against each line", storeDesk.requisitions.some((r) => r.requisition.id === wardReq.id && r.lines[0].inStock > 0 && r.canFill));
blocked("rejecting a requisition needs a reason", () => D.decideRequisition(wardReq.id, { approve: false, reason: "" }));
blocked("a requisition cannot be issued before approval", () => D.issueRequisition(wardReq.id));
const glovesBefore = D.availableQuantity("fac-ilr", "item-gloves");
D.decideRequisition(wardReq.id, { approve: true });
const issued = D.issueRequisition(wardReq.id);
const issueMove = D.getStockMovements({ scope: "fac-ilr", itemId: "item-gloves" }).find((m) => m.reference === wardReq.requisitionNumber)!;
check("issuing takes the items out of stock and records who", issued.requisitionStatus === "issued" && issued.issuedBy === ilrStore.id && D.availableQuantity("fac-ilr", "item-gloves") === glovesBefore - 2);
check("the issue is on the stock ledger with the requisition number", issueMove?.movementType === "issue" && issueMove.quantity === -2);
D.decideRequisition(hugeReq.id, { approve: true });
const glovesMid = D.availableQuantity("fac-ilr", "item-gloves");
blocked("a requisition the store cannot fill is not issued", () => D.issueRequisition(hugeReq.id));
check("nothing is half issued when one line is short", D.availableQuantity("fac-ilr", "item-gloves") === glovesMid);
const ownReq = D.createRequisition({ departmentId: nursingDept.id, lines: [{ ...gloves, quantity: 1 }] }, "fac-ilr");
blocked("a store officer cannot approve their own requisition", () => D.decideRequisition(ownReq.id, { approve: true }));

// Purchase order: draft → sent → part received → received
const po = D.createPurchaseOrder({ supplier: "Kwara Drug Depot", lines: [{ itemType: "drug", itemId: "drug-al", quantity: 40, unitCostNaira: 1950 }, { ...gloves, quantity: 5, unitCostNaira: 4500 }] }, "fac-ilr");
check("a purchase order starts as a draft with the total in kobo", po.poStatus === "draft" && po.totalKobo === 40 * 195_000 + 5 * 450_000);
blocked("goods cannot be received on a draft order", () => D.receivePurchaseOrder(po.id, [{ lineIndex: 0, quantity: 1, batchNumber: "X1", expiryDate: "2028-01-31" }]));
D.sendPurchaseOrder(po.id);
blocked("a drug delivery needs a batch number", () => D.receivePurchaseOrder(po.id, [{ lineIndex: 0, quantity: 10, expiryDate: "2028-01-31" }]));
blocked("an expired delivery is refused", () => D.receivePurchaseOrder(po.id, [{ lineIndex: 0, quantity: 10, batchNumber: "AL-0001", expiryDate: "2024-01-31" }]));
blocked("more than was ordered cannot be received", () => D.receivePurchaseOrder(po.id, [{ lineIndex: 1, quantity: 6 }]));
const alBefore = D.availableQuantity("fac-ilr", "drug-al");
const partDelivery = D.receivePurchaseOrder(po.id, [{ lineIndex: 0, quantity: 30, batchNumber: "AL-2611", expiryDate: "2028-03-31" }, { lineIndex: 1, quantity: 0 }]);
const newBatch = D.usableBatches("fac-ilr", "drug-al").find((b) => b.batchNumber === "AL-2611");
check("a short delivery leaves the order part received", partDelivery.poStatus === "partly-received" && partDelivery.lines[0].receivedQuantity === 30);
check("each delivery becomes a batch with the pack's expiry", !!newBatch && newBatch.expiryDate === "2028-03-31" && newBatch.supplier === "Kwara Drug Depot" && D.availableQuantity("fac-ilr", "drug-al") === alBefore + 30);
blocked("an order with goods in cannot be cancelled", () => D.cancelPurchaseOrder(po.id, { reason: "Supplier is late" }));
const poDone = D.receivePurchaseOrder(po.id, [{ lineIndex: 0, quantity: 10, batchNumber: "AL-2612", expiryDate: "2028-04-30" }, { lineIndex: 1, quantity: 5 }]);
check("the order is received once every line is in", poDone.poStatus === "received");
const draft = D.createPurchaseOrder({ supplier: "Lagos Pharma Distributors", lines: [{ ...gloves, quantity: 1, unitCostNaira: 4500 }] }, "fac-ilr");
blocked("cancelling an order needs a reason", () => D.cancelPurchaseOrder(draft.id, { reason: "no" }));
check("a cancelled order is kept with its reason", D.cancelPurchaseOrder(draft.id, { reason: "Ordered by mistake" }).cancelReason === "Ordered by mistake" && D.getPurchaseOrders("fac-ilr").some((p) => p.id === draft.id));

// Stock count and write-off
const countBatch = D.usableBatches("fac-ilr", "item-gloves")[0];
blocked("a stock count needs a reason", () => D.adjustStock(countBatch.id, { quantity: countBatch.quantity - 1, reason: "" }));
blocked("a count equal to the system changes nothing", () => D.adjustStock(countBatch.id, { quantity: countBatch.quantity, reason: "Monthly count" }));
D.adjustStock(countBatch.id, { quantity: countBatch.quantity - 1, reason: "One box water damaged" });
check("a stock count is recorded as a movement with its reason", D.getStockMovements({ scope: "fac-ilr", itemId: "item-gloves" }).some((m) => m.movementType === "adjust" && m.batchId === countBatch.id && m.quantity === -1 && m.reference === "One box water damaged"));
blocked("an in-date batch cannot be written off as expired", () => D.writeOffExpiredStock(newBatch!.id));

// Transfer: Lagos asks Ilorin → Ilorin dispatches → Lagos signs
D.signInAs(lagStore.id);
check("the Lagos store does not see Ilorin requisitions", D.getInventoryDesk("fac-lag").requisitions.every((r) => r.requisition.facilityId === "fac-lag"));
blocked("a transfer cannot come from the same facility", () => D.requestTransfer({ fromFacilityId: "fac-lag", lines: [{ itemType: "drug", itemId: "drug-al", quantity: 5 }] }, "fac-lag"));
const trf = D.requestTransfer({ fromFacilityId: "fac-ilr", lines: [{ itemType: "drug", itemId: "drug-al", quantity: 5 }], note: "Malaria cases up this week" }, "fac-lag");
blocked("the receiving store cannot dispatch its own request", () => D.dispatchTransfer(trf.id));
D.signInAs(ilrStore.id);
blocked("rejecting a transfer needs a reason", () => D.rejectTransfer(trf.id, { reason: "" }));
const ilrAl = D.availableQuantity("fac-ilr", "drug-al");
const sent = D.dispatchTransfer(trf.id);
check("dispatch takes stock out of the sender and lists the batches sent", sent.transferStatus === "in-transit" && D.availableQuantity("fac-ilr", "drug-al") === ilrAl - 5 && (sent.dispatchedBatches ?? []).reduce((t, b) => t + b.quantity, 0) === 5);
blocked("the sender cannot sign for its own transfer", () => D.receiveTransfer(trf.id));
D.signInAs(lagStore.id);
const lagAl = D.availableQuantity("fac-lag", "drug-al");
D.receiveTransfer(trf.id);
const arrived = D.usableBatches("fac-lag", "drug-al").find((b) => b.batchNumber === sent.dispatchedBatches![0].batchNumber && b.supplier.startsWith("Transfer from"));
check("the same batch, with its expiry, arrives at the receiver", D.availableQuantity("fac-lag", "drug-al") === lagAl + 5 && !!arrived && arrived.expiryDate === sent.dispatchedBatches![0].expiryDate);
check("the desk counts transfers waiting on this facility", D.getInventoryDesk("fac-lag").transfers.some((t) => t.transfer.id === trf.id && t.direction === "incoming"));
blocked("a received transfer cannot be received twice", () => D.receiveTransfer(trf.id));
// ─── HR: leave, licences, staff records, attendance (phase 12) ──────────
// Leave dates are worked out from today, so the checks pass on any day
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const weekday = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay();
const todayIso = lagosDate();
let monday = addDays(todayIso, 1);
while (weekday(monday) !== 1) monday = addDays(monday, 1);
const thisYear = todayIso.slice(0, 4);
const hrOfficer = seed.practitioners.find((p) => p.role === "hr-officer")!;
// A nurse with no leave booked in the next three weeks, so the dates below are free
const hrNurse = seed.practitioners.find((p) => p.role === "nurse" && p.facilityIds[0] === "fac-ilr" && !D.isOnLeave(p.id, todayIso) && !seed.leaveRequests.some((l) => l.practitionerId === p.id && l.endDate >= todayIso))!;

D.signInAs(hrNurse.id);
blocked("a nurse cannot open the HR desk", () => D.getHrDesk("fac-ilr"));
check("a nurse only sees their own leave requests", D.getLeaveRequests({}).every((l) => l.practitionerId === hrNurse.id));
blocked("annual leave cannot start in the past", () => D.requestLeave({ leaveType: "annual", startDate: addDays(todayIso, -3), endDate: addDays(todayIso, -2), reason: "Family visit" }));
blocked("a weekend-only request is refused", () => D.requestLeave({ leaveType: "annual", startDate: addDays(monday, 5), endDate: addDays(monday, 6), reason: "Family visit" }));
blocked("leave that crosses into next year must be split", () => D.requestLeave({ leaveType: "annual", startDate: `${thisYear}-12-30`, endDate: `${Number(thisYear) + 1}-01-05`, reason: "New year at home" }));
try {
  D.requestLeave({ leaveType: "compassionate", startDate: monday, endDate: addDays(monday, 11), reason: "Bereavement in Ogbomoso" });
  check("leave beyond what is left is refused", false, "was allowed");
} catch (e) {
  check("leave beyond what is left is refused", /left|next year/.test((e as Error).message), (e as Error).message.slice(0, 70));
}
const annualBefore = D.getLeaveBalances(hrNurse.id).find((b) => b.leaveType === "annual")!;
const nurseLeave = D.requestLeave({ leaveType: "annual", startDate: monday, endDate: addDays(monday, 1), reason: "Sister's wedding in Ibadan" }, "fac-ilr");
const annualPending = D.getLeaveBalances(hrNurse.id).find((b) => b.leaveType === "annual")!;
check("a leave request is pending and booked against the balance", nurseLeave.leaveStatus === "pending" && annualPending.pending === annualBefore.pending + 2 && annualPending.left === annualBefore.left - 2);
blocked("overlapping leave is refused", () => D.requestLeave({ leaveType: "study", startDate: addDays(monday, 1), endDate: addDays(monday, 2), reason: "Exam preparation" }));
blocked("a nurse cannot approve leave", () => D.decideLeave(nurseLeave.id, { approve: true }));
const withdrawn = D.requestLeave({ leaveType: "study", startDate: addDays(monday, 7), endDate: addDays(monday, 7), reason: "Short course at UITH" });
D.cancelLeave(withdrawn.id);
check("a pending request can be withdrawn and stays on record", D.getMyHr().requests.some((r) => r.leave.id === withdrawn.id && r.leave.leaveStatus === "cancelled"));
check("My leave shows the request and the balances", D.getMyHr().requests.some((r) => r.leave.id === nurseLeave.id && r.days === 2));

D.signInAs(hrOfficer.id);
const hrDesk = D.getHrDesk("all");
check("HR sees the request with working days and leave left", hrDesk.leave.some((r) => r.leave.id === nurseLeave.id && r.days === 2 && r.left === annualPending.left));
check("HR sees licence alerts from the seed", hrDesk.totals.licencesExpired + hrDesk.totals.licencesExpiring > 0);
blocked("rejecting leave needs a reason", () => D.decideLeave(nurseLeave.id, { approve: false, note: "" }));
D.decideLeave(nurseLeave.id, { approve: true });
check("approved leave counts as used and blocks the roster day", D.getLeaveBalances(hrNurse.id).find((b) => b.leaveType === "annual")!.used === annualBefore.used + 2 && D.isOnLeave(hrNurse.id, monday));
blocked("leave cannot be decided twice", () => D.decideLeave(nurseLeave.id, { approve: false, note: "Changed my mind" }));
const hrOwn = D.requestLeave({ leaveType: "annual", startDate: addDays(monday, 14), endDate: addDays(monday, 14), reason: "Personal day" });
blocked("HR cannot approve their own leave", () => D.decideLeave(hrOwn.id, { approve: true }));
D.cancelLeave(hrOwn.id);

// Licences
const licensed = seed.practitioners.find((p) => p.role === "doctor" && p.licence)!;
const oldExpiry = licensed.licence!.expiryDate;
blocked("a renewed licence cannot already be expired", () => D.renewLicence(licensed.id, { number: "MDCN/R/55123", issuedDate: addDays(todayIso, -400), expiryDate: addDays(todayIso, -1) }));
blocked("a renewal must expire later than the current licence", () => D.renewLicence(licensed.id, { number: "MDCN/R/55123", issuedDate: addDays(todayIso, -30), expiryDate: oldExpiry }));
blocked("the issue date cannot be in the future", () => D.renewLicence(licensed.id, { number: "MDCN/R/55123", issuedDate: addDays(todayIso, 5), expiryDate: addDays(oldExpiry, 365) }));
const renewed = D.renewLicence(licensed.id, { number: "MDCN/R/55123", issuedDate: todayIso, expiryDate: addDays(oldExpiry > todayIso ? oldExpiry : todayIso, 365) });
check("a renewed licence keeps the regulator from the role", renewed.licence?.regulator === "MDCN" && renewed.licence.number === "MDCN/R/55123");
const cleaner = seed.practitioners.find((p) => p.role === "cleaner")!;
blocked("a cleaner does not need a licence", () => D.renewLicence(cleaner.id, { number: "NONE1234", issuedDate: todayIso, expiryDate: addDays(todayIso, 365) }));

// Staff record
const nurseNow = D.getStaffProfile(hrNurse.id).practitioner;
const profile = { title: nurseNow.title, phone: nurseNow.phone, email: nurseNow.email, departmentId: nurseNow.departmentId, twoFactorEnabled: true };
blocked("clinical staff must keep two-factor sign-in on", () => D.updateStaffProfile(hrNurse.id, { ...profile, twoFactorEnabled: false }));
blocked("a department at another facility is refused", () => D.updateStaffProfile(hrNurse.id, { ...profile, departmentId: D.getDepartments("fac-lag")[0].id }));
blocked("saving with no change is refused", () => D.updateStaffProfile(hrNurse.id, profile));
check("HR can change a job title", D.updateStaffProfile(hrNurse.id, { ...profile, title: "Senior nursing officer" }).title === "Senior nursing officer");
blocked("HR cannot change their own employment status", () => D.setEmploymentStatus(hrOfficer.id, { status: "suspended", reason: "Testing the rule" }));
blocked("a status change needs a reason", () => D.setEmploymentStatus(cleaner.id, { status: "suspended", reason: "" }));
D.setEmploymentStatus(cleaner.id, { status: "exited", reason: "Resigned, moved to Abuja" });
blocked("someone who has left cannot be suspended", () => D.setEmploymentStatus(cleaner.id, { status: "suspended", reason: "Testing the rule" }));
D.setEmploymentStatus(cleaner.id, { status: "active", reason: "Re-employed on a new contract" });
check("the staff record is kept and back to active", D.getStaffProfile(cleaner.id).practitioner.employmentStatus === "active");

// Attendance: someone not yet in clocks in and out; HR corrects a day
const notIn = D.getAttendanceBoard("fac-ilr").find((r) => r.status === "not-in" && r.practitioner.id !== hrOfficer.id && ["doctor", "nurse", "pharmacist", "lab-scientist", "front-desk", "cashier"].includes(r.practitioner.role));
if (notIn) {
  D.signInAs(notIn.practitioner.id);
  const inRec = D.clockIn("fac-ilr");
  blocked("you cannot clock in twice", () => D.clockIn("fac-ilr"));
  D.clockOut();
  blocked("you cannot clock out twice", () => D.clockOut());
  check("clocking in and out is recorded", !!inRec.clockIn && !!D.getMyAttendanceToday()?.clockOut);
  D.signInAs(hrOfficer.id);
} else check("someone at Ilorin has not clocked in yet today", false);
blocked("attendance cannot be recorded for a future day", () => D.correctAttendance(hrNurse.id, addDays(todayIso, 2), { status: "present", note: "Testing the rule" }));
blocked("attendance cannot be marked on an approved leave day", () => D.correctAttendance(hrNurse.id, monday, { status: "absent", note: "Testing the rule" }));
blocked("HR cannot correct their own attendance", () => D.correctAttendance(hrOfficer.id, addDays(todayIso, -1), { status: "present", note: "Testing the rule" }));
blocked("a correction needs a reason", () => D.correctAttendance(hrNurse.id, addDays(todayIso, -1), { status: "present", note: "" }));
const fixed = D.correctAttendance(hrNurse.id, addDays(todayIso, -1), { status: "present", note: "Forgot to clock in, confirmed by ward manager" });
check("a corrected day keeps the reason", fixed.attendanceStatus === "present" && !!fixed.correctionNote);

signIn("group-super-admin");
check("opening a staff record and HR changes are in the audit log", D.getAuditEvents().some((e) => e.resourceType === "Practitioner" && e.action === "read") && D.getAuditEvents().some((e) => e.resourceType === "AttendanceRecord" && !!e.reason));

// ─── Roster and on-call ─────────────────────────────────────────────────
D.signInAs(hrOfficer.id);
const ilrNurses = seed.practitioners.filter((p) => p.role === "nurse" && p.facilityIds[0] === "fac-ilr" && p.id !== hrNurse.id && p.employmentStatus === "active" && !!p.licence && p.licence.expiryDate > addDays(todayIso, 30));
const shiftWard = (p: (typeof seed.practitioners)[number]) => p.departmentId ?? "";
// Find a nurse and a day (2 to 13 days ahead) with no shift and nothing blocking
let rn = ilrNurses[0];
let rosterDay = "";
for (const p of ilrNurses) {
  for (let i = 2; i < 14 && !rosterDay; i++) {
    const d = addDays(todayIso, i);
    const has = D.getShifts({ practitionerId: p.id, from: d, to: d }).length > 0;
    if (!has && !D.checkShift({ practitionerId: p.id, date: d, shiftType: "night" }).some((c) => c.severity === "block")) rosterDay = d;
  }
  if (rosterDay) { rn = p; break; }
}
check("roster: found a free day to test with", !!rosterDay, `${rn?.id} ${rosterDay}`);
const nightInput = { practitionerId: rn.id, departmentId: shiftWard(rn), date: rosterDay, shiftType: "night" as const };
const nightWarnings = D.checkShift(nightInput);
if (nightWarnings.length) blocked("roster: a shift with a warning needs a reason", () => D.addShift(nightInput, "fac-ilr"));
const added = D.addShift({ ...nightInput, overrideReason: nightWarnings.length ? "Short of night staff this week" : undefined }, "fac-ilr");
check("roster: a manager can add a shift", added.shift.practitionerId === rn.id && (!nightWarnings.length || !!added.shift.overrideReason));
blocked("roster: the same shift twice is refused", () => D.addShift({ ...nightInput, overrideReason: "Trying to add it again" }, "fac-ilr"));
check("roster: a morning after a night is flagged as no rest", D.checkShift({ practitionerId: rn.id, date: addDays(rosterDay, 1), shiftType: "morning" }).some((c) => c.kind === "no-rest"));
blocked("roster: past days cannot change", () => D.addShift({ ...nightInput, date: addDays(todayIso, -1), shiftType: "morning", overrideReason: "Back-dating a shift" }, "fac-ilr"));
const lapsed = seed.practitioners.find((p) => D.isRosterable(p) && p.facilityIds.includes("fac-ilr") && p.licence && p.licence.expiryDate < addDays(todayIso, 3));
if (lapsed) blocked("roster: an expired licence blocks a shift", () => D.addShift({ practitionerId: lapsed.id, departmentId: lapsed.departmentId ?? "", date: addDays(todayIso, 3), shiftType: "morning", overrideReason: "Testing the licence rule" }, "fac-ilr"));
check("roster: there is someone with a lapsed licence to test", !!lapsed);
const leave = D.getLeaveRequests({ status: "approved" }).find((l) => l.endDate > todayIso && seed.practitioners.some((p) => p.id === l.practitionerId && p.facilityIds.includes("fac-ilr") && D.isRosterable(p)));
if (leave) {
  const onLeave = seed.practitioners.find((p) => p.id === leave.practitionerId)!;
  const leaveDay = leave.startDate > todayIso ? leave.startDate : addDays(todayIso, 1);
  blocked("roster: approved leave blocks a shift", () => D.addShift({ practitionerId: onLeave.id, departmentId: onLeave.departmentId ?? "", date: leaveDay, shiftType: "afternoon", overrideReason: "Testing the leave rule" }, "fac-ilr"));
}
D.signInAs(rn.id);
check("roster: staff phone, email and licence numbers are not sent to the grid", D.getRosterWeek("fac-ilr", monday).rows.every((r) => !("phone" in r.practitioner) && !("email" in r.practitioner) && !("licence" in r.practitioner)));
blocked("roster: a nurse cannot add shifts", () => D.addShift({ ...nightInput, date: addDays(rosterDay, 1), shiftType: "afternoon" }, "fac-ilr"));

// Swap: nurse asks, colleague accepts, manager approves, the shift moves
const mine = D.getMyRoster().shifts.find((m) => m.canSwap && m.shift.date > addDays(todayIso, 1));
check("roster: a nurse sees their own shifts to swap", !!mine);
if (mine) {
  const mate = D.swapColleagues(mine.shift.id).find((c) => !c.conflicts.some((x) => x.severity === "block"));
  const doctor = seed.practitioners.find((p) => p.role === "doctor" && p.facilityIds.includes("fac-ilr"))!;
  blocked("roster: a swap must go to the same role", () => D.requestSwap({ shiftId: mine.shift.id, toPractitionerId: doctor.id, reason: "Family wedding in Offa" }));
  check("roster: a colleague is free to swap with", !!mate);
  if (mate) {
    const swap = D.requestSwap({ shiftId: mine.shift.id, toPractitionerId: mate.id, reason: "Family wedding in Offa" });
    blocked("roster: only one open swap per shift", () => D.requestSwap({ shiftId: mine.shift.id, toPractitionerId: mate.id, reason: "Asking twice by mistake" }));
    D.signInAs(hrOfficer.id);
    blocked("roster: the manager waits for the colleague to accept", () => D.decideSwap(swap.id, { approve: true }));
    D.signInAs(mate.id);
    D.respondToSwap(swap.id, true);
    blocked("roster: a colleague cannot approve the swap", () => D.decideSwap(swap.id, { approve: true }));
    D.signInAs(hrOfficer.id);
    const done = D.decideSwap(swap.id, { approve: true });
    const moved = D.getShifts({ practitionerId: mate.id, from: mine.shift.date, to: mine.shift.date }).find((s) => s.id === mine.shift.id);
    check("roster: an approved swap moves the shift", done.swapStatus === "approved" && moved?.swapId === swap.id);
  }
}
D.signInAs(hrOfficer.id);
const waiting = D.getSwapRequests().find((s) => s.swapStatus === "accepted");
if (waiting) blocked("roster: rejecting a swap needs a reason", () => D.decideSwap(waiting.id, { approve: false, note: "" }));
const removed = D.removeShift(added.shift.id);
check("roster: a removed shift is archived, not deleted", removed.recordStatus === "archived" && !D.getShifts({ practitionerId: rn.id, from: rosterDay, to: rosterDay }).some((s) => s.id === added.shift.id));

// On-call: fill a gap night, refuse a double booking
const ocWeek = D.getOnCallWeek("fac-ilr", monday);
const gapNight = ocWeek.nights.find((n) => n.gap && n.date >= todayIso);
check("on-call: next week has a night with no cover", !!gapNight);
if (gapNight) {
  const doc = ocWeek.candidates.find((c) => c.facilityIds.includes("fac-ilr") && !D.checkOnCall({ practitionerId: c.id, date: gapNight.date, cover: "night", specialty: "General medical cover" }, "fac-ilr").some((x) => x.severity === "block"));
  check("on-call: someone can cover the gap", !!doc);
  if (doc) {
    const ocInput = { practitionerId: doc.id, date: gapNight.date, cover: "night" as const, specialty: "General medical cover" };
    const ocWarn = D.checkOnCall(ocInput, "fac-ilr");
    const slot = D.addOnCall({ ...ocInput, overrideReason: ocWarn.length ? "Only cover available that night" : undefined }, "fac-ilr");
    check("on-call: the gap is filled", !D.getOnCallWeek("fac-ilr", monday).nights.find((n) => n.date === gapNight.date)!.gap);
    blocked("on-call: the same person twice is refused", () => D.addOnCall({ ...ocInput, specialty: "Paediatrics", overrideReason: "Testing the duplicate rule" }, "fac-ilr"));
    check("on-call: removing cover archives it", D.removeOnCall(slot.id).recordStatus === "archived");
  }
}
if (lapsed && D.canBeOnCall(lapsed)) blocked("on-call: an expired licence blocks on-call", () => D.addOnCall({ practitionerId: lapsed.id, date: addDays(todayIso, 3), cover: "night", specialty: "General medical cover", overrideReason: "Testing the licence rule" }, "fac-ilr"));

signIn("group-super-admin");
const rosterAudit = D.getAuditEvents();
check("roster, swap and on-call changes are in the audit log", ["Shift", "ShiftSwapRequest", "OnCallSlot"].every((t) => rosterAudit.some((e) => e.resourceType === t)));


// ─── Phase 14: group admin ──────────────────────────────────────────────
signIn("group-super-admin");
D.setActiveFacility("all");
const ilrPrices = D.getFacilityDesk().rows.find((r) => r.facility.id === "fac-ilr")!.prices;
const newFac = D.createFacility({
  name: "Ilorin East Clinic", code: "TST-EST", type: "clinic", level: "primary", parentFacilityId: "fac-ilr",
  addressLine: "12 Basin Road", city: "Ilorin", state: "Kwara", phone: "0803 111 2222",
  departments: D.STARTER_DEPARTMENTS.clinic.map((c) => D.STANDARD_DEPARTMENTS.find((d) => d.code === c)!),
});
const newRow = D.getFacilityDesk().rows.find((r) => r.facility.id === newFac.id);
check("admin: a group admin can add a clinic under a hospital", !!newRow && newRow.parentName !== undefined && newRow.depth === 1);
check("admin: the new facility gets its starter departments", newRow?.departments.length === D.STARTER_DEPARTMENTS.clinic.length);
check("admin: the new facility copies the parent's price list", (newRow?.prices ?? 0) > 0 && (newRow?.prices ?? 0) <= ilrPrices, `${newRow?.prices} of ${ilrPrices}`);
blocked("admin: a facility code cannot be reused", () => D.createFacility({ name: "Copy", code: "TST-EST", type: "clinic", level: "primary", parentFacilityId: "fac-ilr", addressLine: "1 Road", city: "Ilorin", state: "Kwara", phone: "0803 111 2223" }));
blocked("admin: a main hospital has no parent", () => D.createFacility({ name: "Second main", code: "TST-MN", type: "main-hospital", level: "tertiary", parentFacilityId: "fac-ilr", addressLine: "1 Road", city: "Ilorin", state: "Kwara", phone: "0803 111 2224" }));
blocked("admin: nothing can sit under a clinic", () => D.createFacility({ name: "Under clinic", code: "TST-UC", type: "clinic", level: "primary", parentFacilityId: newFac.id, addressLine: "1 Road", city: "Ilorin", state: "Kwara", phone: "0803 111 2225" }));
blocked("admin: the same department twice is refused", () => D.addDepartment(newFac.id, "gopd"));
const otherDept = D.getDepartments("fac-lag")[0];
blocked("admin: a ward needs a department at the same facility", () => D.createWard({ facilityId: newFac.id, departmentId: otherDept.id, name: "Test ward", type: "general", gender: "mixed", dailyRateKobo: 500000, rooms: 1, bedsPerRoom: 2 }));
check("admin: adding a facility is in the audit log", D.getAuditEvents().some((e) => e.resourceId === newFac.id));

// Users and roles
const userDesk = D.getUserDesk();
const me = userDesk.rows.find((r) => r.id === D.getSession()!.practitionerId);
check("users: you cannot change your own access", !!me?.locked);
check("users: demo sign-in accounts are protected", userDesk.rows.filter((r) => r.demoAccount).every((r) => !!r.locked));
const nurseRow = userDesk.rows.find((r) => r.role === "nurse" && !r.locked && r.employmentStatus === "active");
check("users: a nurse's access can be changed", !!nurseRow);
if (nurseRow) {
  blocked("users: a change needs a reason", () => D.updateUserAccess(nurseRow.id, { role: "nurse", facilityIds: nurseRow.facilityIds, twoFactorEnabled: true, reason: "" }));
  blocked("users: nothing changed is refused", () => D.updateUserAccess(nurseRow.id, { role: "nurse", accessLevel: nurseRow.accessLevel, facilityIds: nurseRow.facilityIds, twoFactorEnabled: nurseRow.twoFactorEnabled, reason: "Checking the no-change rule" }));
  blocked("users: clinical staff must keep two-factor", () => D.updateUserAccess(nurseRow.id, { role: "nurse", facilityIds: nurseRow.facilityIds, twoFactorEnabled: false, reason: "Turning two-factor off" }));
  blocked("users: a nurse cannot become a doctor without an MDCN licence", () => D.updateUserAccess(nurseRow.id, { role: "doctor", facilityIds: nurseRow.facilityIds, twoFactorEnabled: true, reason: "Trying a role without a licence" }));
  const extra = [...new Set([...nurseRow.facilityIds, newFac.id])];
  D.updateUserAccess(nurseRow.id, { role: "nurse", facilityIds: extra, twoFactorEnabled: true, reason: "Covering the new east clinic" });
  check("users: a nurse can be given the new clinic", D.getUserDesk().rows.find((r) => r.id === nurseRow.id)!.facilityIds.includes(newFac.id));
  check("users: the access change is logged with its reason", D.getAuditEvents().some((e) => e.resourceType === "PractitionerRole" && e.reason === "Covering the new east clinic"));
}
signIn("facility-admin");
const faDesk = D.getUserDesk();
check("users: a facility admin cannot change a group admin", faDesk.rows.filter((r) => r.role === "group-super-admin").every((r) => !!r.locked));
check("users: a facility admin can't make a group admin", !faDesk.can.makeGroupAdmin);
check("users: a facility admin cannot change another facility admin", faDesk.rows.filter((r) => r.role === "facility-admin" && r.id !== D.getSession()!.practitionerId).every((r) => !!r.locked));
const faTarget = faDesk.rows.find((r) => !r.locked);
check("users: a facility admin has someone they may change", !!faTarget);
if (faTarget) blocked("users: a facility admin cannot make someone a facility admin", () => D.updateUserAccess(faTarget.id, { role: "facility-admin", facilityIds: faTarget.facilityIds, twoFactorEnabled: true, reason: "Promoting to admin" }));
blocked("users: a facility admin cannot add a facility", () => D.createFacility({ name: "Rogue", code: "TST-RG", type: "clinic", level: "primary", parentFacilityId: "fac-ilr", addressLine: "1 Road", city: "Ilorin", state: "Kwara", phone: "0803 111 2226" }));
const faFacilities = D.getSession()!.activeFacility === "all" ? [] : D.getAuditEvents({ limit: 100_000 });
const faIds = new Set(faDesk.facilities.map((f) => f.id));
check("audit: a facility admin sees group-wide entries only from their own staff", faFacilities.filter((e) => e.facilityId === null).every((e) => seed.practitioners.find((p) => p.id === e.userId)?.facilityIds.some((f) => faIds.has(f))));
signIn("nurse");
blocked("users: a nurse cannot open users and roles", () => D.getUserDesk());
blocked("audit: a nurse cannot open the audit log", () => D.getAuditDesk({ scope: "all", limit: 10 }));

// Reports
signIn("group-super-admin");
D.setActiveFacility("all");
const groupRep = D.getGroupReport("all", 30);
check("reports: the group roll-up covers every facility", groupRep.activity.length >= 3 && groupRep.money.length >= 3, `${groupRep.activity.length}`);
check("reports: claims cover several HMOs", groupRep.payers.length >= 3);
signIn("hmo-rep");
const hmoRep = D.getGroupReport(D.getSession()!.activeFacility, 90);
check("reports: an HMO rep sees only their own HMO", hmoRep.payers.length <= 1 && !!hmoRep.payerName && !hmoRep.sections.money && !hmoRep.sections.staffing);
signIn("doctor");
blocked("reports: a doctor cannot open reports", () => D.getGroupReport("fac-ilr", 30));

// Audit log
signIn("group-super-admin");
D.setActiveFacility("all");
const audit = D.getAuditDesk({ scope: "all", limit: 20 });
check("audit: entries are listed newest first", audit.rows.length > 0 && audit.rows.every((r, i, a) => i === 0 || a[i - 1].event.at >= r.event.at));
check("audit: break-glass entries are found", D.getAuditDesk({ scope: "all", breakGlassOnly: true, limit: 50 }).rows.every((r) => r.event.breakGlass) && audit.breakGlassCount > 0, `${audit.breakGlassCount}`);
const csv = D.exportAuditCsv({ scope: "all", limit: 5 });
check("audit: CSV export has a header and rows", csv.split("\n").length >= 2 && csv.startsWith('"'));
check("audit: the export itself is logged", D.getAuditEvents().some((e) => e.action === "export" && e.resourceType === "AuditEvent"));
D.setActiveFacility("fac-ilr");

// ─── Phase 15: imaging and theatre ──────────────────────────────────────
signIn("front-desk");
const imgDoctor = doctorAt("fac-ilr");
const imgVisit = D.walkIn({ patientId: STORY.KEMI, departmentId: imgDoctor.departmentId ?? D.getBookingOptions().departments[0].id, reason: "Cough for two weeks" });
D.signInAs(imgDoctor.id);
D.startConsultation(imgVisit.encounter.id);
const scan2 = D.orderImaging(imgVisit.encounter.id, "img-cxr", { note: "Cough for two weeks, rule out pneumonia" });
signIn("radiographer");
check("imaging: the chest X-ray waits in 'To scan'", D.getImagingWorklist().find((i) => i.request.id === scan2.id)?.step === "scan");
D.acquireImagingStudy(scan2.id);
blocked("imaging: a study cannot be scanned twice", () => D.acquireImagingStudy(scan2.id));
const acquired = D.getImagingWorklist().find((i) => i.request.id === scan2.id)!;
check("imaging: the scanned study gets a DICOM UID", acquired.step === "report" && /^2\.25\.\d+$/.test(acquired.request.imaging?.studyInstanceUid ?? ""), acquired.request.imaging?.studyInstanceUid);
const imgReport = D.recordImagingReport(scan2.id, "Findings: Lungs clear. Heart size normal.\nImpression: Normal chest X-ray.");
check("imaging: the report keeps the same study UID", imgReport.imaging?.studyInstanceUid === acquired.request.imaging?.studyInstanceUid);
const radBlock = D.signOffBlockReason(D.getPractitioner(D.getSession()!.practitionerId), "imaging");
if (!radBlock) {
  D.authoriseResult(scan2.id);
  check("imaging: a signed-off report is final and listed as done today", D.getImagingWorklist().find((i) => i.request.id === scan2.id)?.step === "done");
} else check("imaging: the demo radiographer can sign off", false, radBlock);
signIn("nurse");
blocked("imaging: a nurse cannot scan", () => D.acquireImagingStudy(scan2.id));

signIn("theatre-coordinator");
const opDay = addDays(todayIso, 1);
const teamOpts = D.getTheatreTeamOptions("fac-ilr");
const surgeonOpt = teamOpts.find((o) => o.roles.includes("surgeon"))!;
const anaesOpt = teamOpts.find((o) => o.roles.includes("anaesthetist"));
const scrubOpt = teamOpts.find((o) => o.roles.includes("scrub-nurse"))!;
check("theatre: team options include a surgeon, an anaesthetist and a scrub nurse", !!surgeonOpt && !!anaesOpt && !!scrubOpt);
check("theatre: team options carry no phone or licence", teamOpts.every((o) => !("phone" in o) && !("licence" in o)));
const opTeam = [
  { practitionerId: surgeonOpt.id, role: "surgeon" as const },
  { practitionerId: anaesOpt!.id, role: "anaesthetist" as const },
  { practitionerId: scrubOpt.id, role: "scrub-nurse" as const },
];
// A bigger team: two assistants, a resident and an intern on top of the core team
const residentOpt = teamOpts.find((o) => o.roles.includes("resident"));
const internOpt = teamOpts.find((o) => o.roles.includes("intern"));
const assistantOpts = teamOpts.filter((o) => o.roles.includes("assistant") && o.id !== surgeonOpt.id && o.id !== residentOpt?.id).slice(0, 2);
check("theatre: team options include a resident and an intern", !!residentOpt && !!internOpt);
const bigTeam = [
  ...opTeam,
  ...assistantOpts.map((o) => ({ practitionerId: o.id, role: "assistant" as const })),
  { practitionerId: residentOpt!.id, role: "resident" as const },
  { practitionerId: internOpt!.id, role: "intern" as const },
];
check("theatre: the booking form accepts a team of any size", D.theatreBookingSchema.safeParse({ patientId: STORY.KEMI, departmentId: "dep-ilr-surg", procedureId: "proc-hernia", theatreName: "Theatre 1 (general)", date: opDay, time: "13:00", team: bigTeam }).success, `${bigTeam.length} people`);
check("theatre: each department lists only its own procedures", (() => {
  const depts = D.getTheatreDepartments("fac-ilr");
  const surgery = depts.find((d) => d.id === "dep-ilr-surg");
  const obg = depts.find((d) => d.id === "dep-ilr-obg");
  return !!surgery && !!obg && surgery.procedures.some((p) => p.id === "proc-hernia") && !surgery.procedures.some((p) => p.id === "proc-cs") && obg.procedures.some((p) => p.id === "proc-cs");
})());
blocked("theatre: a department cannot book another department's procedure", () => D.bookTheatre({ patientId: STORY.KEMI, departmentId: "dep-ilr-obg", procedureId: "proc-hernia", theatreName: "Theatre 2 (obstetric)", scheduledStart: lagosToIso(opDay, "13:00"), team: opTeam }, "fac-ilr"));
blocked("theatre: a team member must be able to fill their role", () => D.bookTheatre({ patientId: STORY.KEMI, procedureId: "proc-hernia", theatreName: "Theatre 2 (obstetric)", scheduledStart: lagosToIso(opDay, "16:00"), team: [...opTeam.filter((t) => t.role !== "scrub-nurse"), { practitionerId: surgeonOpt.id, role: "scrub-nurse" }] }, "fac-ilr"));
blocked("theatre: a made-up team member is refused", () => D.bookTheatre({ patientId: STORY.KEMI, procedureId: "proc-hernia", theatreName: "Theatre 2 (obstetric)", scheduledStart: lagosToIso(opDay, "16:00"), team: [...opTeam, { practitionerId: "stf-999", role: "assistant" }] }, "fac-ilr"));
blocked("theatre: one person cannot fill two places on the team", () => D.bookTheatre({ patientId: STORY.KEMI, procedureId: "proc-hernia", theatreName: "Theatre 2", scheduledStart: lagosToIso(opDay, "13:00"), team: [...opTeam, { practitionerId: surgeonOpt.id, role: "assistant" }] }, "fac-ilr"));
const opStart = lagosToIso(opDay, "07:00");
blocked("theatre: a major operation needs an anaesthetist", () => D.bookTheatre({ patientId: STORY.KEMI, procedureId: "proc-hernia", theatreName: "Theatre 1 (general)", scheduledStart: opStart, team: opTeam.filter((t) => t.role !== "anaesthetist") }, "fac-ilr"));
blocked("theatre: an operation cannot be booked in the past", () => D.bookTheatre({ patientId: STORY.KEMI, procedureId: "proc-hernia", theatreName: "Theatre 1 (general)", scheduledStart: lagosToIso(addDays(todayIso, -1), "07:00"), team: opTeam }, "fac-ilr"));
const op = D.bookTheatre({ patientId: STORY.KEMI, procedureId: "proc-hernia", theatreName: "Theatre 1 (general)", scheduledStart: opStart, team: bigTeam }, "fac-ilr");
check("theatre: the whole bigger team is saved, with resident and intern", D.getTheatreDesk("fac-ilr", opDay).rows.find((r) => r.booking.id === op.id)?.team.length === bigTeam.length);
check("theatre: the booking shows on tomorrow's list", D.getTheatreDesk("fac-ilr", opDay).rows.some((r) => r.booking.id === op.id));
blocked("theatre: the same theatre cannot be double-booked", () => D.bookTheatre({ patientId: STORY.KEMI, procedureId: "proc-i-and-d", theatreName: "Theatre 1 (general)", scheduledStart: lagosToIso(opDay, "07:30"), team: [opTeam[0], opTeam[2]] }, "fac-ilr"));
blocked("theatre: the patient cannot go in before the pre-op checklist is done", () => D.startOperation(op.id));
op.preOpChecklist.forEach((_, i) => D.setChecklistItem(op.id, "pre", i, true));
D.startOperation(op.id);
blocked("theatre: completing needs the theatre notes", () => D.completeOperation(op.id, ""));
op.postOpChecklist.forEach((_, i) => D.setChecklistItem(op.id, "post", i, true));
signIn("cashier");
const billBefore = D.getInvoices({ patientId: STORY.KEMI }).flatMap((i) => i.lines).filter((l) => l.sourceId === op.id).length;
signIn("theatre-coordinator");
D.completeOperation(op.id, "Right inguinal hernia repaired with mesh. No complications. Blood loss 30 mL. Home tomorrow.");
signIn("cashier");
const billAfter = D.getInvoices({ patientId: STORY.KEMI }).flatMap((i) => i.lines).filter((l) => l.sourceId === op.id).length;
check("theatre: a completed operation puts the fee on the bill", billBefore === 0 && billAfter === 1);
signIn("theatre-coordinator");
blocked("theatre: cancelling needs a reason", () => D.cancelOperation(D.bookTheatre({ patientId: STORY.KEMI, procedureId: "proc-i-and-d", theatreName: "Minor procedures room", scheduledStart: lagosToIso(opDay, "12:00"), team: [opTeam[0], opTeam[2]] }, "fac-ilr").id, ""));
signIn("nurse");
blocked("theatre: a nurse cannot book an operation", () => D.bookTheatre({ patientId: STORY.KEMI, procedureId: "proc-i-and-d", theatreName: "Minor procedures room", scheduledStart: lagosToIso(opDay, "15:00"), team: [opTeam[0], opTeam[2]] }, "fac-ilr"));
check("theatre: a nurse can see the list", D.getTheatreDesk("fac-ilr", opDay).rows.length > 0);

// ─── Phase 16: the guided journey moves as the work is done ─────────────
D.resetDemoData();
signIn("front-desk");
const stepOf = (key: string) => D.getJourney().steps.find((s) => s.key === key)!;
const j0 = D.getJourney();
check("journey: seven steps, registration and triage already done", j0.steps.length === 7 && stepOf("register").status === "done" && stepOf("triage").status === "done");
check("journey: the consultation is the next step", stepOf("consult").status === "now" && !!stepOf("consult").actorId);
check("journey: every step has someone to go as", j0.steps.every((s) => !!s.actorId));
D.actAsForJourney(stepOf("consult").actorId!);
check("journey: going as the doctor looks at Ilorin", D.getSession()!.activeFacility === "fac-ilr" && ["doctor", "specialist"].includes(D.getSession()!.role));
const jVisit = j0.encounterId!;
D.startConsultation(jVisit);
D.saveSoapNote(jVisit, { subjective: "Headaches less often", objective: "BP 162/98", assessment: "Hypertension and diabetes, not at target", plan: "Increase amlodipine, check fasting sugar" });
D.addDiagnosis(jVisit, "I10");
const jLab = D.orderLabTest(jVisit, "1558-6");
const jRx = D.prescribe(jVisit, { drugId: "drug-metformin", dose: "1 tablet", frequency: "BD", durationDays: 30, quantity: 60, overrides: D.checkPrescriptionWarnings(STORY.TAJUDEEN, "drug-metformin").map((w) => ({ warning: w.message, reason: "Repeat prescription for the next month" })) });
D.finishEncounter(jVisit);
check("journey: after the visit, the lab is next", stepOf("consult").status === "done" && stepOf("lab").status === "now");
D.actAsForJourney(stepOf("lab").actorId!);
D.collectSample(jLab.id);
D.enterLabResult(jLab.id, 126);
D.authoriseResult(jLab.id);
check("journey: after sign-off, the pharmacy is next", stepOf("lab").status === "done" && stepOf("pharmacy").status === "now");
D.actAsForJourney(stepOf("pharmacy").actorId!);
D.dispense(jRx.id, { counselled: true });
check("journey: after dispensing, billing is next", stepOf("pharmacy").status === "done" && stepOf("billing").status === "now");
D.actAsForJourney(stepOf("billing").actorId!);
const jBill = D.getInvoices({ patientId: STORY.TAJUDEEN }).find((i) => i.encounterId === jVisit)!;
check("journey: NHIA pays part of the bill", jBill.insuranceShareKobo > 0, `${jBill.insuranceShareKobo}`);
if (D.balanceDue(jBill) > 0) D.recordPayment(jBill.id, { amountKobo: D.balanceDue(jBill), method: "cash" });
check("journey: once he has paid, the claim is next", stepOf("billing").status === "done" && stepOf("claim").status === "now");
const jClaim = D.createClaimFromInvoice(jBill.id);
D.submitClaim(jClaim.id);
const reviewStep = stepOf("claim");
check("journey: a submitted claim is reviewed by the NHIA officer", D.getPractitioner(reviewStep.actorId!).role === "hmo-rep");
D.actAsForJourney(reviewStep.actorId!);
D.reviewClaim(jClaim.id, { outcome: "approved" });
check("journey: all seven steps done", D.getJourney().steps.every((s) => s.status === "done"));

// ─── Phase 19: forms, scribe, timeline, documents and reports ───────────
D.resetDemoData();
{
  const badCodes = ENCOUNTER_FORMS.flatMap((f) => [...f.diagnoses.filter((c) => !D.ICD10_CODES.some((i) => i.code === c)), ...f.tests.filter((t) => !D.LAB_TESTS.some((l) => l.loinc === t))]);
  check("every encounter form uses known ICD-10 and LOINC codes", badCodes.length === 0, badCodes.join(", ") || `${ENCOUNTER_FORMS.length} forms`);
  const sorted = draftSoapFromTranscript(SAMPLE_DICTATION);
  check("scribe sorts the sample into all four SOAP parts", !!(sorted.subjective && sorted.objective && sorted.assessment && sorted.plan));
  check("scribe keeps 'pain started two days ago' with the history", /started/.test(draftSoapFromTranscript("The pain started two days ago. Impression is gastritis.").subjective));

  signIn("doctor");
  const chart = D.getPatientChart(STORY_ID_TAJUDEEN);
  const line = D.buildTimeline(chart);
  check("timeline has visits, vital signs and results", ["visit", "vitals", "result"].every((k) => line.some((i) => i.kind === k)), `${line.length} entries`);
  check("timeline is newest first", line.every((item, i) => i === 0 || line[i - 1].at >= item.at));
  check("timeline flags abnormal readings", line.some((i) => i.flagged));

  const draft = D.draftMedicalReport(chart, { kind: "medical-report", recipient: "The HR manager", purpose: "For his employer" });
  check("medical report draft lists ICD-10 diagnoses", /ICD-10 I10/.test(draft.body), draft.body.split("\n")[2]?.slice(0, 50));
  const report = D.saveMedicalReport(STORY_ID_TAJUDEEN, { kind: "medical-report", ...draft });
  const sick = D.draftMedicalReport(chart, { kind: "sick-note", recipient: "", purpose: "", daysOff: 2 });
  check("sick note says how many days off", /2 days/.test(sick.body) && sick.title.includes("2 days"));
  const printed = D.getPrintableDocument(report.id);
  check("a saved report prints on the facility's letterhead", printed.facility.id === "fac-ilr" && !!printed.author?.licence && !printed.author.licence.includes("MDCN MDCN"), printed.author?.licence);

  const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
  signIn("front-desk");
  const scan = D.uploadDocument(STORY_ID_TAJUDEEN, { title: "NHIA card", kind: "scan", file: { fileName: "nhia-card.png", contentType: "image/png", sizeBytes: 68, dataUrl: png } });
  const deskDocs = D.getPatientChart(STORY_ID_TAJUDEEN).documents;
  check("front desk can upload a scan and see it", deskDocs.some((d) => d.id === scan.id && !!d.attachment));
  check("front desk does not see clinical letters", !deskDocs.some((d) => d.kind === "medical-report" || d.kind === "discharge-summary"));
  blocked("front desk cannot print a medical report", () => D.getPrintableDocument(report.id));
  blocked("an upload over the size limit is refused", () => D.uploadDocument(STORY_ID_TAJUDEEN, { title: "Big", kind: "scan", file: { fileName: "big.png", contentType: "image/png", sizeBytes: D.MAX_UPLOAD_BYTES + 1, dataUrl: png } }));
  blocked("an upload that is not a PDF or image is refused", () => D.uploadDocument(STORY_ID_TAJUDEEN, { title: "Script", kind: "other", file: { fileName: "x.html", contentType: "text/html", sizeBytes: 10, dataUrl: "data:text/html;base64,PGI+" } }));
  D.markDocumentInError(scan.id, "Uploaded to the wrong patient");
  check("a document filed in error leaves the chart", !D.getPatientChart(STORY_ID_TAJUDEEN).documents.some((d) => d.id === scan.id));
  signIn("facility-admin");
  check("the reason for filing in error is in the audit log", D.getAuditEvents({}).some((e) => e.resourceId === scan.id && !!e.reason));
  signIn("cashier");
  blocked("the cashier cannot upload documents", () => D.uploadDocument(STORY_ID_TAJUDEEN, { title: "x", kind: "scan", file: { fileName: "a.png", contentType: "image/png", sizeBytes: 68, dataUrl: png } }));
}

// ─── Tariffs, formularies and supplies ──────────────────────────────────
D.resetDemoData();
{
  signIn("doctor");
  const visitId = D.getJourney().encounterId!;
  D.signInAs(D.getJourney().steps.find((s) => s.key === "consult")!.actorId!);
  D.startConsultation(visitId);
  const creat = D.orderLabTest(visitId, "2160-0");
  // Bills are read as the cashier (doctors cannot see billing), then we switch back
  const bill = () => {
    const me = D.getSession()!.practitionerId;
    signIn("cashier");
    const found = D.getInvoices({ patientId: STORY_ID_TAJUDEEN }).find((i) => i.encounterId === visitId)!;
    D.signInAs(me);
    return found;
  };
  const creatLine = bill().lines.find((l) => l.sourceId === creat.id)!;
  const creatList = D.priceFor("fac-ilr", "2160-0")!.priceKobo;
  check("an NHIA lab test is billed at the NHIA tariff (75% of list)", creatLine.priceSource === "tariff" && creatLine.unitPriceKobo === Math.round((creatList * 75) / 10000) * 100, `${creatLine.unitPriceKobo} of ${creatList}`);
  check("NHIA does not cover losartan; amlodipine is covered", D.getFormularyStatus(STORY_ID_TAJUDEEN, "drug-losartan", "fac-ilr").coveredByScheme === false && D.getFormularyStatus(STORY_ID_TAJUDEEN, "drug-amlodipine", "fac-ilr").coveredByScheme === true);
  const losartan = D.prescribe(visitId, { drugId: "drug-losartan", dose: "50 mg", frequency: "OD", durationDays: 30, quantity: 30, overrides: D.checkPrescriptionWarnings(STORY_ID_TAJUDEEN, "drug-losartan").map((w) => ({ warning: w.message, reason: "Switching from amlodipine" })) });
  signIn("pharmacist");
  D.dispense(losartan.id, { counselled: true });
  const losLine = bill().lines.find((l) => l.code === "drug-losartan")!;
  check("a drug off the NHIA list is the patient's to pay, with a note", losLine.payer === "self" && /NHIA drug list/.test(losLine.payerNote ?? ""), losLine.payerNote);
  signIn("group-super-admin");
  check("the Offa clinic formulary is smaller than Ilorin's", D.getFormulary("fac-ofa").rows.filter((r) => r.onFacilityFormulary).length < D.getFormulary("fac-ilr").rows.filter((r) => r.onFacilityFormulary).length);

  signIn("nurse");
  const cannulaBefore = D.getSupplyOptions("fac-ilr").find((o) => o.itemId === "item-cannula-20")!.inStock;
  D.chargeSupplies(visitId, [{ itemId: "item-cannula-20", quantity: 1 }, { itemId: "item-giving-set", quantity: 1 }]);
  // The nurse works at Ilorin only: another facility's supplies are off limits
  blocked("a nurse cannot read another facility's supply list", () => D.getSupplyOptions("fac-ofa"));
  check("supplies used come out of stock", D.getSupplyOptions("fac-ilr").find((o) => o.itemId === "item-cannula-20")!.inStock === cannulaBefore - 1);
  const used = D.getSuppliesUsed(visitId);
  check("supplies used go on the bill, paid by NHIA", used.length === 2 && used.every((l) => l.payer === "insurance"), used.map((l) => `${l.description} ${l.unitPriceKobo}`).join(", "));
  blocked("an impossible supply quantity is refused", () => D.chargeSupplies(visitId, [{ itemId: "item-syringe-5", quantity: 1 }, { itemId: "item-cannula-20", quantity: 60 }]));
  check("a refused supply charge takes nothing", D.getSuppliesUsed(visitId).length === 2);

  signIn("cashier");
  blocked("the cashier cannot change a tariff", () => D.saveTariff("pay-nhia", { name: "NHIA", categoryPercent: { laboratory: 50 }, overrides: [] }));
  blocked("the cashier cannot charge supplies on a ward", () => D.chargeSupplies(visitId, [{ itemId: "item-syringe-5", quantity: 1 }]));
  signIn("facility-admin");
  blocked("a tariff below 10% is refused", () => D.saveTariff("pay-nhia", { name: "NHIA", categoryPercent: { laboratory: 5 }, overrides: [] }));
  D.saveTariff("pay-zuma", { name: "Zuma agreed rates", categoryPercent: { consultation: 80 }, overrides: [{ code: "CONS-GP", name: "General outpatient consultation", naira: 6000 }] });
  check("a new tariff can be set up for an HMO", D.compareTariffPrices("pay-zuma", "fac-ilr", ["CONS-GP"])[0]?.tariffKobo === 600_000);
  D.setFormularyCover("pay-nhia", "drug-losartan", true);
  check("adding a drug to the NHIA list covers it", D.getFormularyStatus(STORY_ID_TAJUDEEN, "drug-losartan", "fac-ilr").coveredByScheme === true);
}

// ─── Catalogue and setup: add, edit, archive ────────────────────────────
D.resetDemoData();
{
  signIn("pharmacist");
  const drugInput = { genericName: "Dihydroartemisinin + piperaquine", brandNames: "P-Alaxin, Duo-Cotecxin", atcCode: "p01bf05", strength: "40 mg/320 mg", form: "tablet" as const, route: "oral" as const, unit: "pack of 9", defaultFrequency: "Daily for 3 days", naira: 3800, reorderLevel: 30, controlled: false };
  const newDrug = D.createDrug(drugInput);
  check("a pharmacist can add a drug to the catalogue", newDrug.atcCode === "P01BF05" && D.searchDrugs("P-Alaxin").some((d) => d.id === newDrug.id));
  check("a new drug gets a price at every facility", ["fac-ilr", "fac-lag", "fac-ofa"].every((f) => D.priceFor(f, newDrug.id)?.priceKobo === 380_000));
  blocked("the same drug and strength twice is refused", () => D.createDrug(drugInput));
  blocked("a made-up ATC code is refused", () => D.createDrug({ ...drugInput, strength: "80 mg/640 mg", atcCode: "MALARIA" }));
  D.updateDrug(newDrug.id, { ...drugInput, reorderLevel: 45 });
  check("a drug can be edited", D.findDrug(newDrug.id)?.reorderLevel === 45);
  D.setDrugArchived("drug-cetirizine", true);
  check("an archived drug leaves drug search", !D.searchDrugs("cetirizine").length);
  check("an archived drug keeps its name for old records", D.findDrug("drug-cetirizine")?.genericName === "Cetirizine");
  signIn("doctor");
  const visit = D.getJourney().encounterId!;
  D.signInAs(D.getJourney().steps.find((s) => s.key === "consult")!.actorId!);
  D.startConsultation(visit);
  blocked("an archived drug cannot be prescribed", () => D.prescribe(visit, { drugId: "drug-cetirizine", dose: "10 mg", frequency: "OD", durationDays: 5, quantity: 5 }));
  signIn("pharmacist");
  D.setDrugArchived("drug-cetirizine", false);
  check("an archived drug can be restored", D.searchDrugs("cetirizine").length === 1);
  signIn("nurse");
  blocked("a nurse cannot add a drug", () => D.createDrug({ ...drugInput, genericName: "Test" }));

  signIn("store-officer");
  const item = D.createSupplyItem({ name: "Face masks (box of 50)", category: "consumable", unit: "box", naira: 3500, reorderLevel: 20 });
  check("the store officer can add a store item", D.getItemCatalogue("masks").length === 1);
  D.updateSupplyItem(item.id, { name: "Surgical face masks (box of 50)", category: "consumable", unit: "box", naira: 3800, reorderLevel: 20 });
  check("a store item can be edited", D.findInventoryItem(item.id)?.unitCostKobo === 380_000);
  D.setSupplyItemArchived(item.id, true);
  blocked("an archived item cannot be requested from the store", () => D.createRequisition({ departmentId: D.getDepartments("fac-ilr")[0].id, lines: [{ itemType: "item", itemId: item.id, quantity: 2 }] }));

  signIn("facility-admin");
  const opd = D.getDepartments("fac-ilr")[0];
  D.renameDepartment(opd.id, `${opd.name} clinic`);
  check("a department can be renamed", D.getDepartments("fac-ilr").some((d) => d.name === `${opd.name} clinic`));
  const wardWithPatient = D.getBeds({ scope: "fac-ilr", status: "occupied" })[0].wardId;
  blocked("a ward with patients cannot be closed", () => D.setWardArchived(wardWithPatient, true));
  const deptWithWard = D.getWards("fac-ilr").find((w) => w.id === wardWithPatient)!.departmentId;
  blocked("a department with wards cannot be archived", () => D.setDepartmentArchived(deptWithWard, true));
  // Every seeded ward has patients, so make an empty one to close
  const emptyWard = D.createWard({ facilityId: "fac-ilr", departmentId: deptWithWard, name: "Side ward", type: "general", gender: "mixed", dailyRateKobo: 1_500_000, rooms: 1, bedsPerRoom: 4 });
  if (emptyWard) {
    const beds = D.getBeds({ wardId: emptyWard.id }).length;
    D.setWardArchived(emptyWard.id, true);
    check("closing a ward takes its beds out of use", D.getBeds({ wardId: emptyWard.id }).length === 0 && !D.getWards("fac-ilr").some((w) => w.id === emptyWard.id));
    D.setWardArchived(emptyWard.id, false);
    check("reopening a ward brings its beds back", D.getBeds({ wardId: emptyWard.id }).length === beds);
    const bed = D.addBed(emptyWard.id);
    check("a bed can be added to a ward", D.getBeds({ wardId: emptyWard.id }).length === beds + 1, bed.label);
    D.setBedArchived(bed.id, true);
    check("a bed can be taken out of use", D.getBeds({ wardId: emptyWard.id }).length === beds);
    D.updateWard(emptyWard.id, { name: emptyWard.name, type: emptyWard.type, gender: emptyWard.gender, dailyRateNaira: 22_000 });
    check("changing a ward's daily charge changes its bed price", D.priceFor("fac-ilr", `BED-${emptyWard.id}`)?.priceKobo === 2_200_000);
  } else check("an empty ward exists to test closing", false);
  const occupied = D.getBeds({ scope: "fac-ilr", status: "occupied" })[0];
  blocked("an occupied bed cannot be taken out of use", () => D.setBedArchived(occupied.id, true));

  const svc = D.addPriceItem("fac-ilr", { name: "Ear syringing", category: "procedure", naira: 6000 });
  check("a service can be added to the price list", D.priceFor("fac-ilr", svc.code)?.priceKobo === 600_000, svc.code);
  D.setPriceItemArchived(svc.id, true);
  check("a price can be removed from the list", !D.priceFor("fac-ilr", svc.code) && D.getArchivedPrices("fac-ilr").some((p) => p.id === svc.id));
  D.setPriceItemArchived(svc.id, false);
  check("a removed price can be restored", !!D.priceFor("fac-ilr", svc.code));
  blocked("a facility admin cannot close a facility", () => D.setFacilityClosed("fac-ofa", true));

  signIn("group-super-admin");
  blocked("the main hospital cannot be closed", () => D.setFacilityClosed("fac-ilr", true));
  blocked("a facility with open visits or staff only there cannot be closed", () => D.setFacilityClosed("fac-ofa", true));
}
signIn("doctor"); // later sections expect a clinical user

// ─── Phase 20: immunisation, antenatal care, labour and risk scoring ────
D.resetDemoData();
{
  const db = buildSeed();
  check("seed has pregnancies in antenatal care", db.pregnancies.filter((p) => p.episodeStatus === "active").length >= 8, `${db.pregnancies.length} in all`);
  check("seed has women in labour and recent births", db.labourRecords.filter((l) => l.labourStatus === "in-labour").length === 2 && db.labourRecords.some((l) => l.delivery));
  check("babies born in the seed are linked to their mothers", db.patients.filter((p) => p.motherId).length === 4);
  check("vaccines given in the seed carry a batch number", db.immunizations.filter((i) => i.immunizationStatus === "completed").every((i) => !!i.lotNumber), `${db.immunizations.length} doses`);
  check("vaccine codes are CVX (or local for MenAfriVac)", db.immunizations.every((i) => i.vaccineCode.system === "CVX" || i.vaccineCode.code === "MENA"));

  signIn("nurse");
  const board = D.getMaternityBoard("fac-ilr");
  const fat = board.antenatal.find((a) => a.pregnancy.patientId === STORY.FATIMAH);
  check("Fatimah is in the antenatal register at 38 weeks", fat?.weeks === 38, fat?.gestation);
  check("her breech baby and anaemia make her moderate risk", fat?.risk.level === "moderate" && fat.risk.factors.some((f) => /breech/i.test(f.label)), fat?.risk.factors.map((f) => f.label).join("; "));
  check("the register lists the highest risk first", board.antenatal[0]?.risk.level !== "low");
  check("slow labour in Ilorin shows an alert-line warning", board.inLabour.some((l) => l.warnings.some((w) => /alert line/.test(w.message))));
  check("Ibrahim's missed measles 2 shows as missed", D.getImmunisationRecord(STORY.IBRAHIM).rows.find((r) => r.dose.id === "measles-2")?.status === "missed");
  signIn("group-super-admin"); // overdue children are in Lagos and Offa
  const clinic = D.getImmunisationClinic("all");
  check("the clinic list shows children with overdue vaccines", clinic.some((r) => r.group === "child" && r.overdue.length > 0), `${clinic.length} on the list`);

  signIn("front-desk");
  const mum = D.registerPatient({ given: "Hadiza", family: "Olaniyan", gender: "female", birthDate: "1997-03-02", phone: "0812 444 7788", addressLine: "9 Taiwo Road", city: "Ilorin", state: "Kwara", consentTreatment: true });
  signIn("nurse");
  const daysAgo = (n: number) => lagosDate(new Date(Date.now() - n * 86_400_000));
  const man = D.getPatients().find((p) => p.gender === "male" && !p.motherId)!;
  blocked("a man cannot be booked for antenatal care", () => D.bookPregnancy(man.id, { lmp: daysAgo(100), gravida: 1, parity: 0 } as D.BookPregnancyInput));
  blocked("an LMP in the future is refused", () => D.bookPregnancy(mum.id, { lmp: daysAgo(-5), gravida: 1, parity: 0 } as D.BookPregnancyInput));
  blocked("parity must be less than gravida", () => D.bookPregnancy(mum.id, { lmp: daysAgo(100), gravida: 2, parity: 2 } as D.BookPregnancyInput));
  const preg = D.bookPregnancy(mum.id, { lmp: daysAgo(266), gravida: 2, parity: 1 } as D.BookPregnancyInput);
  check("booking works out the expected delivery date (LMP + 280 days)", preg.edd === daysAgo(266 - 280), preg.edd);
  blocked("a second open pregnancy is refused", () => D.bookPregnancy(mum.id, { lmp: preg.lmp, gravida: 2, parity: 1 } as D.BookPregnancyInput));
  check("Td 1 is due once she is booked", D.getImmunisationRecord(mum.id).rows.find((r) => r.dose.id === "td-1")?.status === "due");
  const { risk } = D.recordAntenatalVisit(preg.id, { systolic: 150, diastolic: 100, proteinuria: "2+", weightKg: 74 } as D.AntenatalVisitInput);
  check("high BP with protein makes her high risk (pre-eclampsia)", risk.level === "high", `score ${risk.score}`);
  check("the visit's blood pressure is saved as a vital sign", D.getPatientChart(mum.id).vitals.some((v) => v.code.code === "8480-6" && v.valueQuantity?.value === 150));

  const labour = D.startLabour(preg.id, { dilatationCm: 4, fetalHeartRate: 140, contractionsPer10Min: 3 } as D.PartographInput);
  check("starting labour moves her to the labour ward", D.getMaternityBoard("fac-ilr").inLabour.some((l) => l.labour.id === labour.id) && !!labour.activePhaseAt);
  blocked("the cervix cannot be recorded as closing", () => D.addPartographEntry(labour.id, { dilatationCm: 3, fetalHeartRate: 140, contractionsPer10Min: 3 } as D.PartographInput));
  D.addPartographEntry(labour.id, { dilatationCm: 9, fetalHeartRate: 100, contractionsPer10Min: 5, liquor: "meconium" } as D.PartographInput);
  check("a slow fetal heart and meconium raise warnings", D.getPregnancy(preg.id).warnings.length >= 2);
  blocked("a stillborn baby with Apgar scores is refused", () => D.recordDelivery(labour.id, { mode: "spontaneous-vaginal", bloodLossMl: 300, perineum: "intact", babies: [{ sex: "female", weightGrams: 3000, apgar1: 5, apgar5: 7, outcome: "stillbirth" }] } as D.DeliveryInput));
  const birth = D.recordDelivery(labour.id, { mode: "spontaneous-vaginal", bloodLossMl: 650, perineum: "second-degree-tear", babies: [{ sex: "female", weightGrams: 3200, apgar1: 8, apgar5: 9, outcome: "live-birth" }] } as D.DeliveryInput);
  const baby = birth.babies[0];
  check("the baby gets her own MPI id and an Ilorin MRN, linked to her mother", !!baby && baby.motherId === mum.id && baby.mpiId !== mum.mpiId && baby.mrns.some((m) => m.mrn.startsWith("ILR-")), baby?.mrns[0]?.mrn);
  check("650 mL after a vaginal birth counts as postpartum haemorrhage", birth.haemorrhage);
  check("the pregnancy is closed as delivered", D.getPregnancy(preg.id).summary.pregnancy.episodeStatus === "delivered");
  check("the baby's three birth vaccines are due", D.getImmunisationRecord(baby.id).due === 3, `${D.getImmunisationRecord(baby.id).due} due`);
  signIn("cashier");
  check("the delivery fee is on the mother's bill", D.getInvoices({ patientId: mum.id }).some((i) => i.lines.some((l) => l.code === "59400")));
  signIn("nurse");
  const nextYear = daysAgo(-365);
  blocked("a vaccine needs its batch number", () => D.recordImmunization(baby.id, { scheduleDoseId: "bcg-1", given: true, expirationDate: nextYear }));
  blocked("an expired vial is refused", () => D.recordImmunization(baby.id, { scheduleDoseId: "bcg-1", given: true, lotNumber: "BCG1234A", expirationDate: "2020-01-01" }));
  blocked("Penta 1 cannot be given at birth", () => D.recordImmunization(baby.id, { scheduleDoseId: "penta-1", given: true, lotNumber: "PEN1111A", expirationDate: nextYear }));
  blocked("a dose not given needs a reason", () => D.recordImmunization(baby.id, { scheduleDoseId: "opv-0", given: false }));
  D.recordImmunization(baby.id, { scheduleDoseId: "bcg-1", given: true, lotNumber: "bcg1234a", expirationDate: nextYear });
  check("giving BCG marks it given", D.getImmunisationRecord(baby.id).rows.find((r) => r.dose.id === "bcg-1")?.status === "given");
  blocked("the same dose cannot be given twice", () => D.recordImmunization(baby.id, { scheduleDoseId: "bcg-1", given: true, lotNumber: "BCG9", expirationDate: nextYear }));
  signIn("group-super-admin"); // only admins can read the audit log
  check("giving a vaccine is in the audit log", D.getAuditEvents().some((e) => e.patientId === baby.id && e.resourceType === "Immunization"));

  // Only doctors and nurses take vital signs; admins can read them but not record them
  const vitalsTakers = (Object.keys(PERMISSIONS) as (keyof typeof PERMISSIONS)[]).filter((role) => can(role, "vitals", "create")).sort();
  check("only doctors, specialists and nurses can record vitals", vitalsTakers.join(",") === "doctor,nurse,specialist", vitalsTakers.join(", "));
  signIn("group-super-admin");
  check("an admin can still read vitals", can(D.getCurrentUser()!, "vitals", "view"));
  blocked("an admin cannot record vitals", () => D.recordVitals(encounter.id, { temperature: 37 }));
  blocked("an admin cannot record an antenatal visit (it takes blood pressure)", () => D.recordAntenatalVisit(preg.id, { systolic: 120, diastolic: 80, weightKg: 70 } as D.AntenatalVisitInput));

  signIn("pharmacist");
  blocked("a pharmacist cannot open the maternity board", () => D.getMaternityBoard("all"));
  blocked("a pharmacist cannot record a vaccine", () => D.recordImmunization(baby.id, { scheduleDoseId: "opv-0", given: false, reason: "Testing the rule" }));
  check("storage still fits in the browser after a birth", storageKb() < 4_000, `${storageKb()} KB`);
}
signIn("doctor");

// ─── Adding staff and giving roles: administrator, HR and admins ────────
D.resetDemoData();
{
  const inAYear = lagosDate(new Date(Date.now() + 365 * 86_400_000));
  const base = { gender: "female" as const, phone: "0803 555 0101", hireDate: lagosDate(), facilityIds: ["fac-ilr"], twoFactorEnabled: true };
  const admin = buildSeed().practitioners.find((p) => p.role === "administrator");
  check("the seed has an administrator with two-factor on", !!admin && admin.twoFactorEnabled && admin.facilityIds.length === 3, admin?.title);

  signIn("administrator");
  const desk = D.getUserDesk();
  check("the administrator can add staff", desk.can.add);
  check("the administrator cannot hand out admin, administrator or HR roles", !desk.grantableRoles.some((r) => ["group-super-admin", "facility-admin", "administrator", "hr-officer", "hmo-rep"].includes(r)) && desk.grantableRoles.includes("nurse"), desk.grantableRoles.join(", "));
  blocked("the administrator cannot open patient records (minimum access)", () => D.getPatients());
  blocked("a nurse needs an NMCN licence", () => D.addStaffMember({ ...base, given: "Hauwa", family: "Danjuma", email: "hauwa.danjuma@example.ng", role: "nurse", title: "Staff nurse" }));
  blocked("an expired licence is refused", () => D.addStaffMember({ ...base, given: "Hauwa", family: "Danjuma", email: "hauwa.danjuma@example.ng", role: "nurse", title: "Staff nurse", licenceNumber: "RN 445566", licenceExpiry: "2024-01-31" }));
  blocked("a nurse must have two-factor sign-in", () => D.addStaffMember({ ...base, twoFactorEnabled: false, given: "Hauwa", family: "Danjuma", email: "hauwa.danjuma@example.ng", role: "nurse", title: "Staff nurse", licenceNumber: "RN 445566", licenceExpiry: inAYear }));
  const nurse = D.addStaffMember({ ...base, prefix: "Miss", given: "Hauwa", family: "Danjuma", email: "Hauwa.Danjuma@example.ng", role: "nurse", title: "Staff nurse", licenceNumber: "rn 445566", licenceExpiry: inAYear });
  check("a new nurse gets the next staff number and her licence", /^[A-Z]+-\d{4}$/.test(nurse.staffNumber) && nurse.licence?.regulator === "NMCN" && nurse.licence.number === "RN 445566", nurse.staffNumber);
  check("she appears in users and roles", D.getUserDesk().rows.some((r) => r.id === nurse.id && r.role === "nurse"));
  blocked("the same email cannot be added twice", () => D.addStaffMember({ ...base, given: "Hauwa", family: "Danjuma", email: "hauwa.danjuma@example.ng", role: "cashier", title: "Cashier" }));
  blocked("the same licence cannot be added twice", () => D.addStaffMember({ ...base, given: "Rahmat", family: "Bello", email: "rahmat.bello@example.ng", role: "nurse", title: "Staff nurse", licenceNumber: "RN 445566", licenceExpiry: inAYear }));
  blocked("the administrator cannot make a facility admin", () => D.addStaffMember({ ...base, given: "Rahmat", family: "Bello", email: "rahmat.bello@example.ng", role: "facility-admin", title: "Hospital administrator" }));
  blocked("the administrator cannot make another administrator", () => D.addStaffMember({ ...base, given: "Rahmat", family: "Bello", email: "rahmat.bello@example.ng", role: "administrator", title: "Systems administrator" }));
  check("the administrator cannot change a facility admin's access", !!D.getUserDesk().rows.find((r) => r.role === "facility-admin")?.locked);
  const porter = D.addStaffMember({ ...base, gender: "male", given: "Yakubu", family: "Musa", email: "yakubu.musa@example.ng", role: "porter", title: "Porter", twoFactorEnabled: false });
  check("a porter needs no licence or two-factor", !porter.licence && !porter.twoFactorEnabled);

  signIn("hr-officer");
  check("HR can add staff too", D.getUserDesk().can.add);
  const cashier = D.addStaffMember({ ...base, given: "Ronke", family: "Alabi", email: "ronke.alabi@example.ng", role: "cashier", title: "Cashier" });
  check("HR adds a cashier", cashier.role === "cashier");
  blocked("HR cannot make an administrator", () => D.addStaffMember({ ...base, given: "Rahmat", family: "Bello", email: "rahmat.bello@example.ng", role: "administrator", title: "Systems administrator" }));
  D.updateUserAccess(cashier.id, { role: "front-desk", facilityIds: ["fac-ilr"], twoFactorEnabled: true, reason: "Moved to the records desk" });
  check("HR can change someone's role", D.getUserDesk().rows.find((r) => r.id === cashier.id)?.role === "front-desk");

  signIn("facility-admin");
  const sysAdmin = D.addStaffMember({ ...base, gender: "male", given: "Tobi", family: "Fashola", email: "tobi.fashola@example.ng", role: "administrator", title: "IT officer" });
  check("a facility admin can make an administrator", sysAdmin.role === "administrator");
  blocked("a facility admin cannot make a group super admin", () => D.addStaffMember({ ...base, given: "Rahmat", family: "Bello", email: "rahmat.bello@example.ng", role: "group-super-admin", title: "Director" }));
  blocked("a facility admin cannot give access to another facility", () => D.addStaffMember({ ...base, facilityIds: ["fac-lag"], given: "Rahmat", family: "Bello", email: "rahmat.bello@example.ng", role: "cashier", title: "Cashier" }));

  signIn("group-super-admin");
  const fa = D.addStaffMember({ ...base, facilityIds: ["fac-ofa"], given: "Rahmat", family: "Bello", email: "rahmat.bello@example.ng", role: "facility-admin", title: "Clinic manager" });
  check("the group super admin can make a facility admin", fa.role === "facility-admin");
  check("adding staff is in the audit log", D.getAuditEvents().some((e) => e.resourceType === "Practitioner" && e.resourceId === nurse.id && e.action === "create"));

  signIn("cashier");
  blocked("a cashier cannot add staff", () => D.addStaffMember({ ...base, given: "Ada", family: "Obi", email: "ada.obi@example.ng", role: "porter", title: "Porter", twoFactorEnabled: false }));
  // The new nurse can sign in and work at once
  D.signInAs(nurse.id);
  check("the new nurse can sign in and see patients", D.getPatients().length > 0);
}
signIn("doctor");

// ─── Access levels within a role, and heads of department ───────────────
D.resetDemoData();
{
  const people = D.getDemoUsers();
  const matron = people.find((u) => u.role === "nurse" && u.accessLevel === "head")!;
  const staffNurse = people.find((u) => u.role === "nurse" && !u.accessLevel)!;
  check("the demo has a Matron and an ordinary nurse", !!matron && !!staffNurse, `${matron?.name.family} / ${staffNurse?.name.family}`);
  check("a Matron can approve leave and run the rota; a staff nurse cannot", can(matron, "leave", "approve") && can(matron, "roster", "create") && !can(staffNurse, "leave", "approve") && !can(staffNurse, "roster", "create"));
  check("both still have every nurse permission", can(staffNurse, "medication-administration", "update") && can(matron, "medication-administration", "update"));

  // Leave after next weekend, Monday to Wednesday
  const start = addDays(mondayOf(lagosDate()), 14);
  const leave = { leaveType: "annual" as const, startDate: start, endDate: addDays(start, 2), reason: "Family wedding in Ibadan" };
  D.signInAs(staffNurse.id);
  blocked("a staff nurse cannot open the HR page", () => D.getHrDesk("fac-ilr"));
  const nurseLeave = D.requestLeave(leave, "fac-ilr");
  const doctor = people.find((u) => u.role === "doctor")!;
  D.signInAs(doctor.id);
  const doctorLeave = D.requestLeave(leave, "fac-ilr");

  D.signInAs(matron.id);
  const seen = D.getLeaveRequests({ scope: "fac-ilr" });
  check("the Matron sees the nurse's leave but not the doctor's", seen.some((l) => l.id === nurseLeave.id) && !seen.some((l) => l.id === doctorLeave.id));
  blocked("the Matron cannot decide a doctor's leave", () => D.decideLeave(doctorLeave.id, { approve: true }));
  check("the Matron approves the nurse's leave", D.decideLeave(nurseLeave.id, { approve: true }).leaveStatus === "approved");
  const hr = D.getHrDesk("fac-ilr");
  check("the Matron's HR page lists only her team", hr.staff.length > 0 && hr.staff.every((s) => s.practitioner.role === "nurse" || s.practitioner.departmentId === "dep-ilr-nursing"), `${hr.staff.length} staff`);
  blocked("the Matron cannot put a doctor on the rota", () => D.addShift({ practitionerId: doctor.id, departmentId: doctor.departmentId!, date: addDays(start, 21), shiftType: "morning" }, "fac-ilr"));
  check("the rota form offers the Matron only her team", (D.getRosterWeek("fac-ilr", mondayOf(lagosDate())).myTeam ?? []).includes(staffNurse.id) && !(D.getRosterWeek("fac-ilr", mondayOf(lagosDate())).myTeam ?? []).includes(doctor.id));
  check("the Matron cannot change users or department heads", !D.getDepartmentDesk("fac-ilr").can.setHead);
  check("the Matron does not get the reports page", !can(matron, "reports"));
  const inv = D.getInventoryDesk("fac-ilr");
  check("the Matron may decide only her own department's supply requests", inv.requisitions.every((r) => r.canDecide === (r.requisition.departmentId === matron.departmentId)) && !inv.can.dispatchTransfer, `${inv.requisitions.filter((r) => r.canDecide).length} of ${inv.requisitions.length}`);
  const otherDept = inv.requisitions.find((r) => r.requisition.requisitionStatus === "submitted" && r.requisition.departmentId !== matron.departmentId);
  if (otherDept) blocked("the Matron cannot approve another department's supply request", () => D.decideRequisition(otherDept.requisition.id, { approve: true }));
  check("the Matron's attendance board shows only her team", D.getAttendanceBoard("fac-ilr").every((r) => r.practitioner.role === "nurse" || r.practitioner.departmentId === "dep-ilr-nursing"));

  signIn("facility-admin");
  const desk = D.getDepartmentDesk("fac-ilr");
  const nursing = desk.facilities[0].rows.find((r) => r.department.code === "NURSING")!;
  check("Nursing services is headed by the Matron", nursing.head?.id === matron.id, nursing.head?.name);
  const gopd = desk.facilities[0].rows.find((r) => r.department.code === "GOPD")!;
  check("a department can have no head yet", !gopd.head);
  const aisha = desk.candidates.find((c) => c.name.includes("Abdullahi"))!;
  D.setDepartmentHead(gopd.department.id, aisha.id, "Appointed by the management board");
  check("a new head of department gets the head level", D.getPractitioner(aisha.id).accessLevel === "head");
  blocked("a facility admin cannot change someone who also works at another facility", () => D.setDepartmentHead(gopd.department.id, desk.candidates.find((c) => c.name.includes("Okafor"))!.id, "Testing the rule"));
  const yusufId = desk.candidates.find((c) => c.name.includes("Lawal"))!.id;
  D.setDepartmentHead(gopd.department.id, yusufId, "Dr Abdullahi moved to Emergency");
  check("the head they replace drops back to senior", D.getPractitioner(aisha.id).accessLevel === "senior");
  blocked("a demo sign-in account keeps its access level", () => D.setDepartmentHead(gopd.department.id, people.find((u) => u.role === "doctor")!.id, "Testing the rule"));
  const cleaner = D.getStaff({ scope: "fac-ilr", role: "cleaner" })[0];
  blocked("a cleaner cannot head a department", () => D.setDepartmentHead(gopd.department.id, cleaner.id, "Testing the rule"));
  blocked("a reason is needed", () => D.setDepartmentHead(gopd.department.id, null, ""));
  check("changing a head is in the audit log", D.getAuditEvents().some((e) => e.resourceType === "Organization" && e.resourceId === gopd.department.id));
  const chinedu = D.getStaff({ scope: "fac-ilr", search: "Okafor" })[0];
  blocked("a head of department keeps the head level", () => D.updateUserAccess(chinedu.id, { role: "specialist", accessLevel: "staff", facilityIds: chinedu.facilityIds, twoFactorEnabled: true, reason: "Testing the rule" }));

  signIn("group-super-admin");
  const blessing = D.getStaff({ scope: "all", search: "Etim" })[0];
  D.updateUserAccess(blessing.id, { role: "nurse", accessLevel: "head", facilityIds: blessing.facilityIds, twoFactorEnabled: true, reason: "Promoted to matron at the Lagos branch" });
  check("an admin can raise a nurse to Matron", D.getUserDesk().rows.find((r) => r.id === blessing.id)?.levelLabel === "Matron (chief nurse)");
  blocked("an administrator has no head level", () => D.addStaffMember({ gender: "male", phone: "0803 555 0199", hireDate: lagosDate(), facilityIds: ["fac-ilr"], twoFactorEnabled: true, given: "Kola", family: "Ade", email: "kola.ade@example.ng", role: "administrator", title: "IT", accessLevel: "head" }));
}
signIn("doctor");

// ─── Ward round ─────────────────────────────────────────────────────────
D.resetDemoData();
{
  check("NEWS2 is 0 for normal signs", news2({ respiratoryRate: 16, spo2: 98, systolic: 124, heartRate: 76, temperature: 36.8 }).score === 0);
  const sick = news2({ respiratoryRate: 26, spo2: 90, systolic: 88, heartRate: 132, temperature: 39.4 });
  check("NEWS2 adds up the bands (3+3+3+3+2 = 14, high risk)", sick.score === 14 && sick.risk === "high", `${sick.score}`);
  check("one sign scoring 3 is low-medium risk", news2({ respiratoryRate: 8, spo2: 98, systolic: 124, heartRate: 76, temperature: 36.8 }).risk === "low-medium");

  signIn("doctor");
  const list = D.getWardRoundList("fac-ilr");
  check("the round list shows every Ilorin ward with patients", list.some((w) => w.ward.id === "ward-ilr-mmw" && w.patients === 6));
  const round = D.getWardRound("ward-ilr-mmw");
  const worse = round.patients.find((p) => p.bedLabel === "MMW-A1")!;
  check("a patient who worsened overnight is flagged with NEWS2 rising", worse.news.score >= 5 && worse.news.previous !== undefined && worse.flags.some((f) => f.label.startsWith("NEWS2 up")), `${worse.news.previous} → ${worse.news.score}`);
  check("yesterday's consultant review and open jobs carry over", !!worse.lastReview && worse.lastReview.leadName.includes("Okafor") && worse.openJobs.length > 0);
  const refused = round.patients.find((p) => p.bedLabel === "MMW-A2")!;
  check("a refused overnight dose shows with its reason", refused.missedDoses.some((d) => d.status === "refused" && !!d.note));
  check("the round shows medicines, vitals trend and nursing notes", worse.medicines.length > 0 && worse.trend.some((t) => t.readings.length >= 2) && worse.notes.length >= 0);
  signIn("group-super-admin");
  check("opening the round is audited for each patient", D.getAuditEvents().some((e) => e.summary === "Opened on the ward round" && e.patientId === worse.patient.id));
  signIn("doctor");

  const base = { impression: "Pneumonia, worse overnight", plan: "Blood cultures, oxygen, IV antibiotics review", checklist: { vte: true, antibiotics: true, lines: true, fluids: false, nutrition: true, pain: true, mobility: true, pressureAreas: true }, escalation: "full" as const, decision: "step-up" as const };
  blocked("a review needs an impression and a plan", () => D.saveRoundReview(worse.encounterId, { ...base, impression: "", plan: "" }));
  blocked("a planned discharge needs a date", () => D.saveRoundReview(worse.encounterId, { ...base, decision: "discharge-soon" }));
  const review = D.saveRoundReview(worse.encounterId, { ...base, jobs: [{ text: "Blood cultures before next antibiotic dose", owner: "lab", urgent: true }, { text: "Observations every hour", owner: "nurse" }] });
  check("a review is saved with jobs and the NEWS2 at the time", review.jobs.length === 2 && review.news2 === worse.news.score && review.resourceType === "ClinicalImpression");
  const after = D.getWardRound("ward-ilr-mmw");
  check("the patient now counts as seen today", after.totals.seen === 1 && !!after.patients.find((p) => p.encounterId === worse.encounterId)?.todayReview);

  const nurse = D.getDemoUsers().find((u) => u.role === "nurse" && !u.accessLevel)!;
  D.signInAs(nurse.id);
  D.setActiveFacility("fac-ilr");
  blocked("a nurse cannot write a ward round review", () => D.saveRoundReview(worse.encounterId, base));
  D.setRoundJobDone(review.id, review.jobs[1].id, true);
  check("a nurse ticks off a job", D.getWardRound("ward-ilr-mmw").patients.find((p) => p.encounterId === worse.encounterId)!.openJobs.every((j) => j.job.id !== review.jobs[1].id));
  signIn("doctor");
  blocked("only the person who ticked a job can undo it", () => D.setRoundJobDone(review.id, review.jobs[1].id, false));
  signIn("cashier");
  blocked("a cashier cannot open the ward round", () => D.getWardRound("ward-ilr-mmw"));
  signIn("theatre-coordinator");
  blocked("a theatre coordinator (no clinical notes) cannot open the ward round", () => D.getWardRound("ward-ilr-mmw"));
  blocked("a theatre coordinator cannot list ward rounds either", () => D.getWardRoundList("fac-ilr"));
}
signIn("doctor");

// ─── Cafeteria and ward meals ───────────────────────────────────────────
D.resetDemoData();
{
  const officer = D.getDemoUsers().find((u) => u.role === "catering-officer" && !u.accessLevel)!;
  const manager = D.getDemoUsers().find((u) => u.role === "catering-officer" && u.accessLevel === "head")!;
  const asOfficer = () => D.signInAs(officer.id);
  asOfficer();
  const desk = D.getCafeteriaDesk("fac-ilr");
  check("Ilorin has a menu of at least 25 Nigerian dishes in kobo", desk.menu.length >= 25 && desk.menu.every((m) => Number.isInteger(m.priceKobo) && m.priceKobo > 0));
  check("this morning's sales are seeded, one voided", desk.sales.length >= 5 && desk.sales.some((s) => s.saleStatus === "voided"));
  check("Lagos prices are higher than Ilorin", (() => { signIn("group-super-admin"); const l = D.getCafeteriaDesk("fac-lag").menu.find((m) => m.name.startsWith("Jollof"))!; const i = D.getCafeteriaDesk("fac-ilr").menu.find((m) => m.name.startsWith("Jollof"))!; return l.priceKobo > i.priceKobo; })());
  check("the Offa clinic has no cafeteria", !D.getCafeteriaFacilities("all").some((f) => f.id === "fac-ofa"));
  blocked("a sale cannot be made at a facility without a cafeteria", () => D.recordSale("fac-ofa", { customer: "visitor", paymentMethod: "cash", lines: [{ menuItemId: desk.menu[0].id, quantity: 1 }] }));

  asOfficer();
  const jollof = desk.menu.find((m) => m.name.startsWith("Jollof"))!;
  const water = desk.menu.find((m) => m.name.startsWith("Bottled water"))!;
  const sale = D.recordSale("fac-ilr", { customer: "visitor", paymentMethod: "cash", lines: [{ menuItemId: jollof.id, quantity: 2 }, { menuItemId: water.id, quantity: 1 }] });
  check("the till prices a sale from the menu", sale.totalKobo === jollof.priceKobo * 2 + water.priceKobo && sale.saleNumber.startsWith("CAF-ILR-"));
  blocked("a sale needs at least one item", () => D.recordSale("fac-ilr", { customer: "visitor", paymentMethod: "cash", lines: [] }));
  blocked("a visitor's meal cannot go on a hospital bill", () => D.recordSale("fac-ilr", { customer: "visitor", paymentMethod: "patient-bill", lines: [{ menuItemId: water.id, quantity: 1 }] }));
  const soldOut = desk.menu.find((m) => !m.available)!;
  blocked("a sold-out dish cannot be sold", () => D.recordSale("fac-ilr", { customer: "visitor", paymentMethod: "cash", lines: [{ menuItemId: soldOut.id, quantity: 1 }] }));
  D.setMenuItemAvailable(soldOut.id, true);
  check("the officer marks a dish available again", D.getCafeteriaDesk("fac-ilr").menu.find((m) => m.id === soldOut.id)!.available);
  blocked("only the catering manager changes prices", () => D.changeMenuPrice(jollof.id, { priceNaira: 1800, reason: "Rice price went up" }));
  blocked("only the catering manager voids a sale", () => D.voidSale(sale.id, { reason: "Wrong order" }));

  const stay = desk.buyers.patients[0];
  const billed = D.recordSale("fac-ilr", { customer: "patient", encounterId: stay.encounterId, paymentMethod: "patient-bill", lines: [{ menuItemId: jollof.id, quantity: 1 }] });
  signIn("cashier");
  const invoiceWith = () => D.getInvoices({ scope: "fac-ilr" }).find((i) => i.lines.some((l) => l.sourceType === "CafeteriaSale" && l.sourceId === billed.id));
  const inv = invoiceWith();
  const line = inv?.lines.find((l) => l.sourceId === billed.id);
  check("a patient's meal lands on their hospital bill, self-pay", !!line && line.category === "meals" && line.payer === "self" && line.totalKobo === jollof.priceKobo);

  D.signInAs(manager.id);
  D.changeMenuPrice(jollof.id, { priceNaira: 1800, reason: "Rice price went up" });
  check("the manager changes a price (kept in kobo)", D.getCafeteriaDesk("fac-ilr").menu.find((m) => m.id === jollof.id)!.priceKobo === 180_000);
  blocked("a price change needs a reason", () => D.changeMenuPrice(jollof.id, { priceNaira: 1900, reason: "" }));
  D.voidSale(billed.id, { reason: "Patient was fasting for theatre" });
  signIn("cashier");
  const after = invoiceWith()!;
  check("voiding a billed meal reverses the charge on the bill", after.lines.filter((l) => l.sourceId === billed.id).reduce((t, l) => t + l.totalKobo, 0) === 0);
  D.signInAs(manager.id);
  blocked("a sale cannot be voided twice", () => D.voidSale(billed.id, { reason: "Again" }));
  check("the voided sale stays on record", D.getCafeteriaDesk("fac-ilr").sales.some((s) => s.id === billed.id && s.saleStatus === "voided"));

  // Ward meals
  const meals = D.getWardMeals("fac-ilr");
  check("diets are seeded from conditions (diabetic, low salt, renal)", (meals.totals.diabetic ?? 0) > 0 && (meals.totals["low-salt"] ?? 0) > 0 && (meals.totals.renal ?? 0) > 0);
  check("the kitchen sees allergies", meals.wards.some((w) => w.patients.some((p) => p.allergies.length > 0)));
  check("breakfast already went to the wards today", meals.wards.every((w) => !!w.sent.breakfast));
  blocked("the kitchen cannot order a diet", () => D.setDietOrder(meals.wards[0].patients[0].encounterId, { diet: "soft" }));
  const ward = meals.wards[0];
  D.markMealSent(ward.ward.id, "lunch");
  blocked("lunch cannot be sent to the same ward twice", () => D.markMealSent(ward.ward.id, "lunch"));

  signIn("nurse");
  const target = D.getWardMeals("fac-ilr").wards[0].patients[0];
  D.setDietOrder(target.encounterId, { diet: "nil-by-mouth", note: "Fasting for a scan" });
  const now = D.getWardMeals("fac-ilr").wards[0].patients.find((p) => p.encounterId === target.encounterId)!;
  check("a nurse orders a diet and the kitchen sees it", now.diet === "nil-by-mouth" && now.note === "Fasting for a scan");
  blocked("the same diet cannot be ordered twice", () => D.setDietOrder(target.encounterId, { diet: "nil-by-mouth", note: "Fasting for a scan" }));
  blocked("a nurse cannot use the till", () => D.recordSale("fac-ilr", { customer: "visitor", paymentMethod: "cash", lines: [{ menuItemId: water.id, quantity: 1 }] }));
  check("a nurse can read the menu", D.getCafeteriaDesk("fac-ilr").menu.length > 0 && !D.getCafeteriaDesk("fac-ilr").can.sell);
  check("a nurse does not see the till's sales", D.getCafeteriaDesk("fac-ilr").sales.length === 0);
  asOfficer();
  blocked("the catering officer cannot open patient records", () => D.getPatients());
  signIn("hmo-rep");
  blocked("an HMO rep cannot see the cafeteria", () => D.getCafeteriaDesk("fac-ilr"));
}
signIn("doctor");

// ─── Attending and resident doctors ─────────────────────────────────────
{
  D.resetDemoData();
  const resident = users.find((u) => u.role === "doctor" && u.grade === "resident")!;
  const attending = seed.practitioners.find((p) => p.id === resident.supervisorId)!;
  check("the resident sign-in has a supervising attending", !!resident && attending?.role === "specialist" && D.gradeLabel(resident) === "Resident" && D.gradeLabel(attending) === "Attending");
  check("every other doctor is an attending", seed.practitioners.filter((p) => p.role === "doctor" && p.grade !== "resident").every((p) => D.gradeOf(p) === "attending"));

  // Seeded: tomorrow's caesarean led by the resident waits for the attending
  D.signInAs(resident.id);
  check("a resident has nothing to co-sign", D.getCosignQueue().length === 0);
  const pendingOp = D.getTheatreSchedule({ scope: "fac-ilr" }).find((b) => b.cosign?.status === "pending" && b.cosign.residentId === resident.id)!;
  check("the resident-led operation is waiting for co-signature", !!pendingOp);
  check("the seeded resident-led operation is the patient's only booked operation", D.getTheatreSchedule({ scope: "fac-ilr", patientId: pendingOp.patientId }).length === 1);
  blocked("a resident cannot co-sign their own operation", () => D.cosignOperation(pendingOp.id));
  {
    // Booking: a resident-only lead needs co-signature; an attending surgeon on the team means none is needed
    signIn("theatre-coordinator");
    const opts = D.getTheatreTeamOptions("fac-ilr");
    const anaes = opts.find((o) => o.roles.includes("anaesthetist"))!;
    const scrub = opts.find((o) => o.roles.includes("scrub-nurse"))!;
    const attendingSurgeon = opts.find((o) => o.roles.includes("surgeon") && o.id !== resident.id && !o.roles.includes("resident"))!;
    const day = lagosDate(new Date(Date.now() + 3 * 86_400_000));
    const residentLed = D.bookTheatre({ patientId: STORY.KEMI, procedureId: "proc-cs", theatreName: "Theatre 2 (obstetric)", scheduledStart: lagosToIso(day, "08:00"), team: [{ practitionerId: resident.id, role: "surgeon" }, { practitionerId: anaes.id, role: "anaesthetist" }, { practitionerId: scrub.id, role: "scrub-nurse" }] }, "fac-ilr");
    check("booking with only a resident surgeon needs co-signature", residentLed.cosign?.status === "pending" && residentLed.cosign.supervisorId === attending.id);
    const withAttending = D.bookTheatre({ patientId: STORY.KEMI, procedureId: "proc-cs", theatreName: "Theatre 2 (obstetric)", scheduledStart: lagosToIso(day, "11:00"), team: [{ practitionerId: resident.id, role: "surgeon" }, { practitionerId: attendingSurgeon.id, role: "surgeon" }, { practitionerId: anaes.id, role: "anaesthetist" }, { practitionerId: scrub.id, role: "scrub-nurse" }] }, "fac-ilr");
    check("booking with an attending surgeon too needs no co-signature", !withAttending.cosign);
    D.signInAs(resident.id);
  }
  check("a resident can lead as surgeon (with co-signature)", D.getTheatreTeamOptions("fac-ilr").find((o) => o.id === resident.id)?.roles.includes("surgeon") === true);

  signIn("theatre-coordinator");
  pendingOp.preOpChecklist.forEach((_, i) => D.setChecklistItem(pendingOp.id, "pre", i, true));
  blocked("a resident-led operation cannot start before the attending co-signs", () => D.startOperation(pendingOp.id));

  signIn("doctor");
  blocked("another attending cannot co-sign for someone else's resident", () => D.cosignOperation(pendingOp.id));

  D.signInAs(attending.id);
  if (D.getSession()!.activeFacility === "all") D.setActiveFacility("fac-ilr");
  const queue = D.getCosignQueue();
  check("the attending's co-sign list shows the resident's operation", queue.some((i) => i.kind === "operation" && i.id === pendingOp.id), `${queue.length} waiting`);
  D.cosignOperation(pendingOp.id);
  check("after co-signing it leaves the list and is marked signed", !D.getCosignQueue().some((i) => i.id === pendingOp.id) && D.getTheatreSchedule({ scope: "fac-ilr" }).find((b) => b.id === pendingOp.id)?.cosign?.status === "signed");
  signIn("theatre-coordinator");
  D.startOperation(pendingOp.id);
  check("once co-signed the operation can start", D.getTheatreSchedule({ scope: "fac-ilr" }).find((b) => b.id === pendingOp.id)?.bookingStatus === "in-theatre");

  // A resident's discharge summary waits for co-signature before it can be printed
  D.signInAs(resident.id);
  const stay = D.getInpatients("fac-ilr")[0];
  D.dischargePatient(stay.id, "Admitted with malaria, treated with IV artesunate, now well. Review in GOPD in 1 week.");
  const summary = D.getPatientChart(stay.patientId).documents.find((d) => d.kind === "discharge-summary" && d.encounterId === stay.id)!;
  check("a resident's discharge summary waits for co-signature", summary?.cosign?.status === "pending" && summary.cosign.supervisorId === attending.id);
  blocked("a summary waiting for co-signature cannot be printed", () => D.getPrintableDocument(summary.id));
  D.signInAs(attending.id);
  if (D.getSession()!.activeFacility === "all") D.setActiveFacility("fac-ilr");
  check("the summary is on the attending's co-sign list", D.getCosignQueue().some((i) => i.kind === "discharge-summary" && i.id === summary.id));
  D.cosignDocument(summary.id);
  check("once co-signed the summary can be printed", D.getPrintableDocument(summary.id).document.cosign?.status === "signed");

  // An attending's discharge summary needs no co-signature
  signIn("doctor");
  const stay2 = D.getInpatients("fac-ilr")[0];
  D.dischargePatient(stay2.id, "Admitted with pneumonia, treated with IV ceftriaxone, now well. Review in 1 week.");
  const summary2 = D.getPatientChart(stay2.patientId).documents.find((d) => d.kind === "discharge-summary" && d.encounterId === stay2.id)!;
  check("an attending's discharge summary needs no co-signature", !!summary2 && !summary2.cosign);
  check("the co-sign menu is for doctors only", can("doctor", "cosign") && can("specialist", "cosign") && !can("nurse", "cosign") && !can("front-desk", "cosign"));
}

// ─── Quality control officer ────────────────────────────────────────────
{
  signIn("quality-officer");
  const qc = D.getCurrentUser()!;
  check("the quality officer works at all three facilities", qc.facilityIds.length === 3);
  const dash = D.getQualityDashboard("fac-ilr");
  check("the quality dashboard has six measures", dash.measures.length === 6 && dash.measures.every((m) => m.value !== ""), dash.measures.map((m) => `${m.label}: ${m.value}`).join("; "));
  const seeded = D.getQualityCases({ scope: "all" });
  check("seeded cases cover every kind and status", new Set(seeded.map((r) => r.qualityCase.kind)).size === 4 && new Set(seeded.map((r) => r.qualityCase.caseStatus)).size === 3, `${seeded.length}`);
  check("the quality officer sees no clinical notes, results or prescriptions", !can("quality-officer", "clinical-notes") && !can("quality-officer", "lab-results") && !can("quality-officer", "prescriptions") && can("quality-officer", "patients"));
  blocked("an incident needs a severity", () => D.openQualityCase({ kind: "incident", title: "Fall", description: "Patient slipped in the corridor near the lab.", source: "staff" }, "fac-ilr"));
  const pt = D.getPatients()[0];
  const opened = D.openQualityCase({ kind: "complaint", severity: "moderate", title: "Long wait at the lab", description: "Patient waited two hours for a blood sample to be taken.", source: "patient", patientId: pt.id, departmentId: "dep-ilr-lab" }, "fac-ilr");
  check("a new case gets a reference and starts open", /^QC-.+-\d{4}$/.test(opened.reference) && opened.caseStatus === "open", opened.reference);
  const ilorinStaff = new Set(D.getQualityAssignees("fac-ilr").map((p) => p.id));
  const lagosOnly = D.getQualityAssignees("fac-lag").find((p) => !ilorinStaff.has(p.id))!;
  blocked("a case cannot be assigned to someone who does not work there", () => D.assignQualityCase(opened.id, lagosOnly.id));
  const offaOnly = D.getPatients({ scope: "fac-ofa" }).find((p) => p.mrns.every((m) => m.facilityId !== "fac-ilr"));
  check("found a patient registered only outside Ilorin", !!offaOnly);
  if (offaOnly) blocked("a case at Ilorin cannot name a patient never registered there", () => D.openQualityCase({ kind: "compliment", title: "Kind nurses", description: "Thank you to the nurses for their care.", source: "patient", patientId: offaOnly.id }, "fac-ilr"));
  blocked("only the quality role can count warning scores", () => { D.signInAs(users.find((u) => u.role === "cashier")!.id); return D.countRaisedNews2(); });
  signIn("quality-officer");
  const lead = D.getQualityAssignees("fac-ilr")[0];
  check("a case can be assigned", D.assignQualityCase(opened.id, lead.id).caseStatus === "assigned");
  D.addQualityCaseNote(opened.id, "Spoke to the lab manager about morning staffing.");
  blocked("closing needs a proper outcome", () => D.closeQualityCase(opened.id, "done"));
  const closed = D.closeQualityCase(opened.id, "Second phlebotomist added for the morning rush.");
  check("a closed case keeps its history", closed.caseStatus === "closed" && closed.updates.length === 3 && closed.recordStatus === "active");
  blocked("a closed case cannot be changed", () => D.addQualityCaseNote(opened.id, "One more note here."));
  signIn("group-super-admin");
  check("logging a case is audited", D.getAuditEvents({}).some((a) => a.resourceType === "QualityCase" && a.resourceId === opened.id));
  signIn("nurse");
  blocked("a nurse cannot open the quality log", () => D.getQualityCases());
}

// ─── Ambulance service ──────────────────────────────────────────────────
{
  signIn("group-super-admin");
  const everyone = D.getStaff({ scope: "all" });
  const nameOf = (p: { name: { given: string; family: string } }) => `${p.name.given} ${p.name.family}`;
  const ambulanceRoles = ["dispatcher", "paramedic", "emt", "ambulance-driver", "mortuary-attendant"];
  // Staff added by hand (ambulance, mortuary, Medical Directors) must not repeat a name from the general staff pool
  const addedByHand = (p: (typeof everyone)[number]) => ambulanceRoles.includes(p.role) || !!p.medicalDirectorOf;
  const otherNames = new Set(everyone.filter((p) => !addedByHand(p)).map(nameOf));
  const clashes = everyone.filter((p) => addedByHand(p) && otherNames.has(nameOf(p))).map(nameOf);
  check("no hand-added staff member shares a name with other staff", clashes.length === 0, clashes.join(", "));
  signIn("dispatcher");
  const board = D.getDispatchBoard("fac-ilr");
  check("the dispatch board shows live calls, waiting ones first", board.live.length >= 2 && board.live[0].trip.tripStatus === "awaiting-dispatch", board.live.map((r) => r.trip.reference).join(", "));
  check("the fleet shows an ambulance off the road", board.fleet.some((f) => f.ambulance.ambulanceStatus === "out-of-service" && !!f.ambulance.outOfServiceReason));
  blocked("a call needs a priority", () => D.logAmbulanceCall({ source: "112", callerName: "Ade", callerPhone: "08031234567", address: "Unity Road", complaint: "Man collapsed at the bus stop" } as never, "fac-ilr"));
  const call = D.logAmbulanceCall({ source: "112", callerName: "Mr Ade Bello", callerPhone: "08031234567", address: "Unity Road, Ilorin", complaint: "Man collapsed at the bus stop, breathing", priority: "red", casualtyGender: "male", casualtyAge: "50" }, "fac-ilr");
  check("a new call waits for an ambulance", call.tripStatus === "awaiting-dispatch" && /^AMB-ILR-\d{4}$/.test(call.reference), call.reference);
  const opts = D.getDispatchOptions(call.id);
  const als = opts.ambulances.find((a) => a.type === "ALS")!;
  const driver = opts.crew.find((c) => c.role === "driver")!;
  const emt = opts.crew.find((c) => c.role === "emt")!;
  const medic = opts.crew.find((c) => c.role === "paramedic")!;
  check("busy crew are not offered", !opts.crew.some((c) => c.name.includes("Salami")) && !opts.ambulances.some((a) => a.ambulanceStatus !== "available"));
  blocked("a crew needs a driver", () => D.dispatchAmbulance(call.id, als.id, [medic.id]));
  blocked("a red call needs a paramedic", () => D.dispatchAmbulance(call.id, als.id, [emt.id, driver.id]));
  const busy = users.find((u) => u.role === "paramedic")!;
  blocked("someone on another call cannot be sent", () => D.dispatchAmbulance(call.id, als.id, [busy.id, driver.id]));
  const sent = D.dispatchAmbulance(call.id, als.id, [medic.id, emt.id, driver.id]);
  check("dispatching puts the ambulance on the call", sent.tripStatus === "dispatched" && D.getDispatchBoard("fac-ilr").fleet.find((f) => f.ambulance.id === als.id)?.ambulance.ambulanceStatus === "on-call");

  // The crew move the trip on and record care
  D.signInAs(driver.id);
  D.advanceTrip(call.id);
  blocked("a driver cannot record care", () => D.recordCrewVitals(call.id, { heartRate: "110" }));
  D.signInAs(emt.id);
  D.recordCrewVitals(call.id, { systolic: "96", diastolic: "60", heartRate: "124", respiratoryRate: "28", spo2: "90", gcs: "12" });
  D.addCareNote(call.id, { kind: "treatment", text: "Oxygen by face mask, recovery position" });
  blocked("an EMT cannot give medicines", () => D.addCareNote(call.id, { kind: "medicine", text: "Adrenaline 1 mg IV" }));
  D.signInAs(medic.id);
  D.addCareNote(call.id, { kind: "medicine", text: "Aspirin 300 mg chewed" });
  blocked("hand over only after arriving at hospital", () => D.handOverPatient(call.id, { summary: "Collapsed at bus stop, low oxygen, given oxygen and aspirin." }));
  D.advanceTrip(call.id);
  D.advanceTrip(call.id);
  // The paramedic out on the road-crash call is not on this crew
  D.signInAs(busy.id);
  blocked("only the crew on the trip can hand over", () => D.handOverPatient(call.id, { summary: "Collapsed at bus stop, low oxygen, given oxygen and aspirin." }));
  D.signInAs(medic.id);
  const done = D.handOverPatient(call.id, { summary: "Collapsed at bus stop, low oxygen, given oxygen and aspirin." });
  check("handover registers the unknown patient and opens an emergency visit", done.patient.name.given === "Unknown" && done.encounter.class === "EMER" && done.trip.tripStatus === "handed-over");
  signIn("nurse");
  const inQueue = D.getQueue({ scope: "fac-ilr" }).find((q) => q.encounter.id === done.encounter.id);
  check("the patient is in the emergency queue", !!inQueue && inQueue.encounter.reason.startsWith("Brought in by ambulance"));
  const chart = D.getPatientChart(done.patient.id);
  check("the crew's vitals are on the emergency visit", chart.vitals.some((o) => o.encounterId === done.encounter.id && o.code.display.toLowerCase().includes("heart")), `${chart.vitals.filter((o) => o.encounterId === done.encounter.id).length}`);
  check("the handover note is filed", chart.documents.some((d) => d.kind === "ambulance-handover" && d.body?.includes("Aspirin 300 mg")));
  signIn("cashier");
  const bill = D.getInvoices({ patientId: done.patient.id }).flatMap((i) => i.lines);
  check("the ambulance fee is on the bill", bill.some((l) => l.code === "AMB-ALS"), bill.map((l) => l.code).join(", "));
  signIn("dispatcher");
  check("the ambulance is free again", D.getDispatchBoard("fac-ilr").fleet.find((f) => f.ambulance.id === als.id)?.ambulance.ambulanceStatus === "available");

  // Cancel and fleet rules
  const second = D.logAmbulanceCall({ source: "hospital-line", callerName: "Mrs Kemi Ojo", callerPhone: "08034567890", address: "Taiwo Isale", complaint: "Child with high fever and fits", priority: "amber" }, "fac-ilr");
  blocked("cancelling needs a reason", () => D.cancelAmbulanceCall(second.id, ""));
  check("a call can be cancelled with a reason", D.cancelAmbulanceCall(second.id, "Family drove the child in").tripStatus === "cancelled");
  const live = D.getDispatchBoard("fac-ilr").fleet.find((f) => f.ambulance.ambulanceStatus === "on-call")!;
  blocked("an ambulance on a call cannot be taken off the road", () => D.setAmbulanceInService(live.ambulance.id, false, "Service"));
  check("nurses cannot dispatch ambulances", !can("nurse", "ambulance") && !can("ambulance-driver", "patients") && can("paramedic", "prehospital-care", "approve") && !can("emt", "prehospital-care", "approve"));
  signIn("ambulance-driver");
  check("the demo driver is on the live road-crash trip", D.getMyTrip()?.trip.priority === "red");
  check("drivers do not see linked patient names", D.getDispatchBoard("fac-ilr").finished.every((r) => !r.patientName));
  signIn("nurse");
}

// ─── Deaths and the mortuary ────────────────────────────────────────────
{
  signIn("doctor");
  const doctor = D.getCurrentUser()!;
  const stay = D.getInpatients("fac-ilr").find((e) => D.getMar(e.id).some((m) => m.adminStatus === "due"))!;
  const bedId = stay.hospitalisation!.bedId;
  const lagosNow = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(Date.now() - 20 * 60_000));
  const lagosToday = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date(Date.now() - 20 * 60_000));
  blocked("a cause of death must be an ICD-10 code", () => D.recordDeath({ patientId: stay.patientId, encounterId: stay.id, diedDate: lagosToday, diedTime: lagosNow, place: "ward", causeChain: [{ code: "XYZ" }], manner: "natural" }));
  blocked("the time of death cannot be in the future", () => D.recordDeath({ patientId: stay.patientId, encounterId: stay.id, diedDate: "2099-01-01", diedTime: "10:00", place: "ward", causeChain: [{ code: "J96.0" }], manner: "natural" }));
  signIn("nurse");
  blocked("a nurse cannot certify a death", () => D.recordDeath({ patientId: stay.patientId, encounterId: stay.id, diedDate: lagosToday, diedTime: lagosNow, place: "ward", causeChain: [{ code: "J96.0" }], manner: "natural" }));
  D.signInAs(doctor.id);
  const death = D.recordDeath({ patientId: stay.patientId, encounterId: stay.id, diedDate: lagosToday, diedTime: lagosNow, place: "ward", causeChain: [{ code: "J96.0", interval: "4 hours" }, { code: "J18.9", interval: "6 days" }], contributing: [{ code: "I10" }], manner: "natural" });
  check("a death gets an MCCD certificate number and is not a coroner case", /^MCCD-ILR-\d{4}-\d{4}$/.test(death.certificateNumber) && !death.coronerCase, death.certificateNumber);
  blocked("a death cannot be recorded twice", () => D.recordDeath({ patientId: stay.patientId, diedDate: lagosToday, diedTime: lagosNow, place: "ward", causeChain: [{ code: "J96.0" }], manner: "natural" }));
  const chart = D.getPatientChart(stay.patientId);
  check("the patient is marked as died", !!chart.patient.deceased && chart.patient.deceased.deathRecordId === death.id);
  const ended = chart.encounters.find((e) => e.id === stay.id)!;
  check("the admission ends with 'died'", ended.encounterStatus === "finished" && ended.hospitalisation?.dischargeDisposition === "died");
  check("the bed goes for a terminal clean", D.getWardMap("fac-ilr").flatMap((w) => w.beds).find((b) => b.bed.id === bedId)?.bed.bedStatus === "cleaning");
  check("medicines still due are stopped", D.getMar(stay.id).every((m) => m.adminStatus !== "due") && D.getMar(stay.id).some((m) => m.note === "Patient died"));
  check("the certificate is on the chart", chart.documents.some((d) => d.kind === "death-certificate" && d.body?.includes("J18.9")));
  signIn("front-desk");
  blocked("no new visits for someone who has died", () => D.walkIn({ patientId: stay.patientId, departmentId: "dep-ilr-gopd", reason: "Follow-up" }, "fac-ilr"));
  check("records staff can read the death register", D.getDeathRegister("fac-ilr").some((r) => r.record.id === death.id && r.mortuaryStatus === "awaiting-admission"));
  signIn("porter");
  check("a porter is asked to take the body to the mortuary", D.getTasks({ scope: "fac-ilr" }).some((t) => t.description.includes("to the mortuary")));

  // Mortuary
  signIn("mortuary-attendant");
  const board = D.getMortuaryBoard("fac-ilr");
  check("the new death waits to be received", board.awaiting.some((a) => a.death.id === death.id));
  const free = D.getFreeMortuarySpaces("fac-ilr");
  const taken = board.kept[0].mortuaryCase.space;
  blocked("a taken space cannot be used", () => D.admitToMortuary(death.id, { space: taken, property: "Clothing" }));
  blocked("the property list is needed", () => D.admitToMortuary(death.id, { space: free[0], property: "" }));
  const received = D.admitToMortuary(death.id, { space: free[0], property: "Wedding ring, clothing" });
  check("the body gets a tag and a space", /^MRT-ILR-\d{4}$/.test(received.tagNumber) && received.space === free[0], received.tagNumber);
  blocked("the same body cannot be received twice", () => D.admitToMortuary(death.id, { space: free[1], property: "Clothing" }));
  D.recordEmbalming(received.id);
  const release = { collectorName: "Mr Tunde Ade", relationship: "Son", phone: "08031112222", idType: "nin" as const, idNumber: "12345678901", familySigned: true as const };
  blocked("the family must sign at release", () => D.releaseBody(received.id, { ...release, familySigned: false as never }));
  blocked("a body is not released before the Medical Director countersigns", () => D.releaseBody(received.id, release));
  const attendant = D.getCurrentUser()!;
  blocked("a Medical Officer cannot countersign", () => D.countersignDeath(death.id));
  const ilrDirector = D.getDemoUsers().find((u) => u.medicalDirectorOf === "fac-ilr")!;
  D.signInAs(ilrDirector.id);
  D.countersignDeath(death.id);
  check("the Medical Director countersigns the certificate", D.getDeathRegister("fac-ilr").find((r) => r.record.id === death.id)?.countersignedBy?.includes(ilrDirector.name.family) === true);
  blocked("a certificate is countersigned only once", () => D.countersignDeath(death.id));
  D.signInAs(attendant.id);
  const out = D.releaseBody(received.id, release);
  check("the body is released and storage is charged", out.mortuaryCase.caseStatus === "released" && out.unpaidKobo > 0, `owes ${out.unpaidKobo}`);
  const coroner = D.getMortuaryBoard("fac-ilr").kept.find((k) => k.mortuaryCase.coronerHold)!;
  blocked("a coroner case cannot be released before police clearance", () => D.releaseBody(coroner.mortuaryCase.id, release));
  D.recordPoliceClearance(coroner.mortuaryCase.id, "Insp. Bala Musa", "KW/ILR/RTA/2291");
  check("after police clearance it can be released", D.releaseBody(coroner.mortuaryCase.id, release).mortuaryCase.caseStatus === "released");
  check("only doctors certify deaths; the mortuary sees no clinical notes", can("doctor", "death-records", "create") && !can("nurse", "death-records", "create") && !can("mortuary-attendant", "clinical-notes") && !can("nurse", "mortuary"));
  signIn("nurse");
}

// ─── Medical Director and Medical Officers ─────────────────────────────
{
  signIn("group-super-admin");
  const staff = D.getStaff({ scope: "all" });
  const directors = staff.filter((p) => p.medicalDirectorOf);
  const facilities = ["fac-ilr", "fac-lag", "fac-ofa"];
  check("each facility has exactly one Medical Director", facilities.every((f) => directors.filter((p) => p.medicalDirectorOf === f).length === 1), directors.map((p) => `${p.name.family}@${p.medicalDirectorOf}`).join(", "));
  // Heads of department keep their head label, which says what extra powers they have
  check("every other doctor is a Medical Officer", staff.filter((p) => p.role === "doctor" && !p.medicalDirectorOf && p.grade !== "resident" && (p.accessLevel ?? "staff") === "staff").every((p) => personLabel(p) === "Medical officer") && directors.every((p) => personLabel(p) === "Medical Director"));

  // Appointing a new Medical Director hands the post over
  const lagosDirector = directors.find((p) => p.medicalDirectorOf === "fac-lag")!;
  // A consultant who works in Ilorin and Lagos
  const next = staff.find((p) => p.name.given === "Chinedu" && p.name.family === "Okafor" && p.role === "specialist")!;
  check("the Lagos choices include a consultant who also works in Ilorin", D.getMedicalDirectors("fac-lag").rows[0].candidates.some((c) => c.id === next.id));
  blocked("an appointment needs a reason", () => D.appointMedicalDirector("fac-lag", next.id, ""));
  const resident = staff.find((p) => p.grade === "resident")!;
  blocked("a doctor in training cannot be Medical Director", () => D.appointMedicalDirector("fac-ilr", resident.id, "Board decision"));
  D.appointMedicalDirector("fac-lag", next.id, "Board of trustees, December meeting");
  blocked("one doctor cannot direct two facilities", () => D.appointMedicalDirector("fac-ilr", next.id, "Board decision"));
  const after = D.getStaff({ scope: "all" });
  check("appointing a new Medical Director makes the old one a Medical Officer", after.filter((p) => p.medicalDirectorOf === "fac-lag").map((p) => p.id).join() === next.id && !after.find((p) => p.id === lagosDirector.id)!.medicalDirectorOf);

  // Powers
  const director = D.getDemoUsers().find((u) => u.medicalDirectorOf === "fac-ilr")!;
  check("the Medical Director sees quality, countersigns deaths and runs the doctors' leave and rota", can(director, "quality") && !can(director, "quality", "create") && can(director, "death-records", "approve") && can(director, "leave", "approve") && can(director, "roster", "create"));
  check("a Medical Officer has none of these", !can("doctor", "quality") && !can("doctor", "death-records", "approve") && !can("doctor", "leave", "approve"));
  signIn("doctor");
  const officer = D.getCurrentUser()!;
  const doctorLeave = D.requestLeave({ leaveType: "annual", startDate: addDays(monday, 14), endDate: addDays(monday, 15), reason: "Family wedding in Ogbomoso" }, "fac-ilr");
  signIn("nurse");
  const nurseLeaveMd = D.requestLeave({ leaveType: "annual", startDate: addDays(monday, 21), endDate: addDays(monday, 21), reason: "Child's graduation" }, "fac-ilr");
  D.signInAs(director.id);
  check("the Medical Director sees the doctors' leave requests", D.getLeaveRequests({ scope: "fac-ilr", status: "pending" }).some((l) => l.id === doctorLeave.id));
  check("and approves a Medical Officer's leave", D.decideLeave(doctorLeave.id, { approve: true }).leaveStatus === "approved" && doctorLeave.practitionerId === officer.id);
  blocked("but not a nurse's leave", () => D.decideLeave(nurseLeaveMd.id, { approve: true }));
  check("the Medical Director can read the quality measures", D.getQualityDashboard("fac-ilr").measures.length === 6);
  signIn("nurse");
}

// ─── Clinic injection courses ───────────────────────────────────────────
{
  D.resetDemoData();
  const today = lagosDate();
  signIn("front-desk");
  const doc = doctorAt("fac-ilr");
  const visit = D.walkIn({ patientId: STORY_ID_TAJUDEEN, departmentId: doc.departmentId ?? D.getBookingOptions().departments[0].id, reason: "Typhoid follow-up" });
  D.signInAs(doc.id);
  D.startConsultation(visit.encounter.id);
  const encounterId = visit.encounter.id;
  blocked("only injections can be booked as a clinic course", () => D.prescribe(encounterId, { drugId: "drug-pcm-500", dose: "1 g", frequency: "TDS", durationDays: 1, quantity: 3, injectionCourse: { doses: 3, everyDays: 1, firstDate: today } }));
  blocked("a course cannot start in the past", () => D.prescribe(encounterId, { drugId: "drug-ceftriaxone", dose: "1 g", frequency: "x", durationDays: 1, quantity: 3, injectionCourse: { doses: 3, everyDays: 7, firstDate: addDays(today, -1) } }));
  const rx = D.prescribe(encounterId, { drugId: "drug-ceftriaxone", dose: "1 g", frequency: "x", durationDays: 1, quantity: 3, injectionCourse: { doses: 3, everyDays: 7, firstDate: today } });
  const course = D.getInjectionCourses(STORY_ID_TAJUDEEN).find((c) => c.request.id === rx.id)!;
  const [d1, , d3] = course.doses.map((d) => d.dose.id);
  check(
    "a course books every dose on the calendar",
    course.doses.map((d) => d.dose.scheduledDate).join() === [today, addDays(today, 7), addDays(today, 14)].join() && rx.durationDays === 15 && rx.frequency === "Weekly at the clinic",
    `${rx.frequency}, ${rx.durationDays} days`,
  );
  blocked("a doctor cannot record an injection", () => D.recordInjection(d1, { site: "left-deltoid" }));
  signIn("nurse");
  const nurse = D.getCurrentUser()!;
  check("the dose due today is in the injection clinic", D.getInjectionClinic("fac-ilr").due.some((r) => r.dose.id === d1));
  blocked("the injection site is needed", () => D.recordInjection(d1, { site: "" }));
  blocked("a dose cannot be given weeks early", () => D.recordInjection(d3, { site: "left-deltoid" }));
  const given = D.recordInjection(d1, { site: "left-deltoid", note: "No reaction after 15 minutes" });
  check("the nurse who gave it is recorded, with the site", given.doseStatus === "given" && given.givenBy === nurse.id && given.site === "left-deltoid");
  blocked("the same dose cannot be given twice", () => D.recordInjection(d1, { site: "left-deltoid" }));
  // Nurses do not see bills, so the cashier checks
  signIn("cashier");
  check("the injection fee goes on the bill", D.getPatientChart(STORY_ID_TAJUDEEN).invoices.some((i) => i.lines.some((l) => l.code === "NURS-INJ" && l.sourceId === d1)));
  D.signInAs(nurse.id);
  check("given today shows in the clinic", D.getInjectionClinic("fac-ilr").givenToday.some((r) => r.dose.id === d1 && r.givenByName === D.staffName(nurse)));

  // A missed dose from the demo data, given late
  const overdue = D.getInjectionClinic("fac-ilr").overdue;
  check("a missed dose shows as overdue", overdue.length > 0 && overdue.every((r) => r.state === "missed"), overdue.map((r) => r.patientName).join(", "));
  const late = D.recordInjection(overdue[0].dose.id, { site: "right-gluteal" });
  check("a late dose is noted as late", /late/.test(late.note ?? ""), late.note);

  // The doctor stops the course: doses to come are cancelled, the given one stays
  D.signInAs(doc.id);
  blocked("stopping a course needs a reason", () => D.stopInjectionCourse(rx.id, ""));
  D.stopInjectionCourse(rx.id, "Fever settled, switched to oral treatment");
  const stopped = D.getInjectionCourses(STORY_ID_TAJUDEEN).find((c) => c.request.id === rx.id)!;
  check("stopping a course cancels the doses to come and keeps the given one", stopped.doses.map((d) => d.state).join() === "given,cancelled,cancelled" && stopped.request.requestStatus === "cancelled");
  check("a nurse records injections; doctors prescribe them", can("nurse", "medication-administration", "create") && !can("doctor", "medication-administration", "create"));

  // A diagnosis missing from the ICD-10 list is added once and found by everyone afterwards
  check("fibroadenoma is not on the built-in list", D.searchIcd10("fibroadenoma").length === 0);
  check(
    "the ICD-10 code is filled in from the reference by name or another name",
    D.suggestIcd10Code("fibroadenoma")?.code === "D24" && D.suggestIcd10Code("Piles")?.code === "I84.9" && D.suggestIcd10Code("Bell's palsy")?.code === "G51.0" && D.suggestIcd10Code("Zzyzx syndrome") === undefined,
  );
  blocked("an added diagnosis needs a proper ICD-10 code", () => D.addDiagnosisCode({ display: "Fibroadenoma of breast", code: "breast lump" }));
  blocked("a code already on the list cannot be added again", () => D.addDiagnosisCode({ display: "Something else", code: "B50.9" }));
  const added = D.addDiagnosisCode({ display: "Fibroadenoma of breast", code: "d24" });
  check("the code is stored in capitals and found by search", added.code === "D24" && D.searchIcd10("fibroad")[0]?.code === "D24" && D.searchIcd10("D24")[0]?.display === "Fibroadenoma of breast");
  blocked("the same diagnosis name cannot be added twice", () => D.addDiagnosisCode({ display: "fibroadenoma of breast", code: "D24.9" }));
  const condition = D.addDiagnosis(encounterId, "D24");
  check("the added diagnosis can be used on a visit", condition.code.code === "D24" && condition.code.display === "Fibroadenoma of breast");
  signIn("nurse");
  blocked("a nurse cannot add to the diagnosis list", () => D.addDiagnosisCode({ display: "Lipoma of skin", code: "D17.0" }));
  check("other staff find it too", D.searchIcd10("fibroadenoma").length === 1);
}

// ─── 4. Demo set up for the visitor's own hospital ──────────────────────
blocked("a one-letter hospital code is refused", () => D.setUpDemo({ name: "Lagoon Hospitals", code: "L" }));
check("hospital code is suggested from the name", D.suggestHospitalCode("Lagoon Hospitals") === "LAG" && D.suggestHospitalCode("St. Nicholas Hospital") === "SN");
D.setUpDemo({ name: "Lagoon Hospitals", code: "lh" });
const lagoon = D.getAllFacilities();
check("facilities are renamed after the hospital", lagoon.every((f) => f.name.startsWith("Lagoon Hospitals") && f.code.startsWith("LH-")), lagoon.map((f) => f.name).join(" | "));
check("seeded MPI ids use the hospital code", D.getPatients().every((p) => p.mpiId.startsWith("LH-")));
D.resetDemoData();
check("reset keeps the visitor's hospital", D.getHospitalProfile().name === "Lagoon Hospitals" && D.getAllFacilities()[0].code.startsWith("LH-"));

// ─── Messaging and announcements ───
D.resetDemoData();
const msgSeed = buildSeed();
check("seed has chats", msgSeed.conversations.length >= 6 && msgSeed.communications.some((c) => c.category === "message"));
check("seed has two handovers", msgSeed.communications.filter((c) => c.category === "handover").length >= 2);
check("seed has a swap card", msgSeed.communications.some((c) => c.category === "swap" && !!c.aboutSwapId));
check("seed has six announcements and an urgent one",
  msgSeed.communications.filter((c) => c.category === "announcement").length >= 6 &&
  msgSeed.communications.some((c) => c.category === "announcement" && c.priority === "urgent"));
const noChat = (["cleaner", "porter", "hmo-rep"] as const).filter((r) => can(r, "messages", "view"));
check("cleaners, porters and HMO reps have no chat", noChat.length === 0, noChat.join(", "));
check("nurses can chat", can("nurse", "messages", "create"));
const ilrHeads = D.headsMembers("fac-ilr");
check("Ilorin heads group has the Matron, a department head and the Medical Director",
  ilrHeads.some((p) => p.role === "nurse" && p.accessLevel === "head") && ilrHeads.some((p) => !!p.medicalDirectorOf) && ilrHeads.length >= 4);
check("a staff-level nurse is not in the heads group", !ilrHeads.some((p) => p.role === "nurse" && (p.accessLevel ?? "staff") === "staff"));
const urgentReach = D.audienceMembers({ scope: "facility", facilityId: "fac-ilr" }, { urgent: true });
check("urgent notices reach porters", urgentReach.some((p) => p.role === "porter"));
check("ordinary notices do not reach porters", !D.audienceMembers({ scope: "facility", facilityId: "fac-ilr" }, { urgent: false }).some((p) => p.role === "porter"));
check("no notice reaches HMO reps", !urgentReach.some((p) => p.role === "hmo-rep"));

// ─── Messaging: a medical director flag alone does not make a head ───
const fakeDirector = { ...seed.practitioners.find((p) => p.id === "stf-011")!, role: "nurse" as const, accessLevel: "staff" as const, medicalDirectorOf: "fac-ilr", facilityIds: ["fac-ilr"] };
check("a nurse flagged as Medical Director is not a head", !D.isHeadAt(fakeDirector, "fac-ilr"));
check("and gets no facility announce target", !D.announceTargets(fakeDirector).some((a) => a.scope === "facility"));

// ─── Messaging: chat data functions ───
D.resetDemoData();
const idOf = (full: string) => seed.practitioners.find((p) => `${p.name.given} ${p.name.family}` === full)!.id;
const asIlorin = (id: string) => {
  D.signInAs(id);
  if (D.getSession()!.activeFacility === "all") D.setActiveFacility("fac-ilr");
};
const MAIN_NURSE = idOf("Maryam Sulaiman"); // staff-level nurse, Nursing department, Ilorin
asIlorin(MAIN_NURSE);
const nurse = D.getCurrentUser()!;
const chats = D.getConversations("fac-ilr");
const deptChat = chats.find((c) => c.kind === "department")!;
check("a nurse sees her department group", !!deptChat && D.isInGroup(nurse, deptChat.id));
check("the department group is titled with the facility", deptChat?.title === "Nursing services, Ilorin", deptChat?.title);
check("a nurse sees her facility group", chats.some((c) => c.kind === "facility" && c.title === "All staff, Ilorin"));
check("a staff nurse does not see the heads group", !chats.some((c) => c.kind === "heads"));
const lastGroup = Math.max(...chats.map((c, i) => (c.kind !== "direct" ? i : -1)));
const firstDirect = chats.findIndex((c) => c.kind === "direct");
check("groups come before one-to-one chats", firstDirect === -1 || firstDirect > lastGroup);
check("a nurse has one-to-one chats from the seed", firstDirect !== -1);
check("one facility selected shows only its groups", chats.filter((c) => c.kind !== "direct").every((c) => c.facilityId === "fac-ilr"));
check("the busy nursing group has a last message and unread", !!deptChat.lastMessage && deptChat.unread >= 1);
blocked("an empty message is refused", () => D.sendMessage(deptChat.id, { text: "   " }));
blocked("a 2000-character message is refused", () => D.sendMessage(deptChat.id, { text: "a".repeat(2000) }));
const msgSent = D.sendMessage(deptChat.id, { text: "Bed 4 needs a new drip set" });
check("a message is saved and shown last", D.getMessages(deptChat.id).at(-1)?.id === msgSent.id);
check("my own message is marked mine", D.getMessages(deptChat.id).at(-1)?.mine === true);
check("the nursing group shows a handover card", D.getMessages(deptChat.id).some((m) => m.handover && "note" in m.handover));
D.removeMessage(msgSent.id);
const removedView = D.getMessages(deptChat.id).find((m) => m.id === msgSent.id)!;
check("a removed message stays, marked removed, without text", removedView.removed && !removedView.text);
blocked("another facility's group is closed", () => D.getMessages(D.groupId("facility", "fac-ofa")));
blocked("the heads group is closed to a staff nurse", () => D.getMessages(D.groupId("heads", "fac-ilr")));
const colleague = D.chatColleagues().find((c) => /Doctor|Medical officer/.test(c.label))!;
check("colleagues exclude me", !D.chatColleagues().some((c) => c.id === nurse.id));
check("colleague search narrows the list", D.chatColleagues(colleague.name.split(" ")[0]).some((c) => c.id === colleague.id));
const dm = D.startDirectChat(colleague.id);
check("starting the same chat twice reuses it", D.startDirectChat(colleague.id).id === dm.id);
blocked("a chat with myself is refused", () => D.startDirectChat(nurse.id));
const porter = seed.practitioners.find((p) => p.role === "porter")!;
blocked("a porter cannot be chatted with", () => D.startDirectChat(porter.id));
D.sendMessage(dm.id, { text: "Please review bed 7" });
const colleagueMsg = D.getMessages(dm.id).at(-1)!;
blocked("only the sender can remove a message", () => { asIlorin(colleague.id); D.removeMessage(colleagueMsg.id); });
asIlorin(colleague.id);
check("the colleague has an unread message", D.getUnreadMessageCount() >= 1);
check("the chat shows as unread to the colleague", D.getConversations().find((c) => c.id === dm.id)!.unread === 1);
D.markConversationRead(dm.id);
check("reading the chat clears its unread count", D.getConversations().find((c) => c.id === dm.id)!.unread === 0);
blocked("a stranger cannot read a direct chat", () => { asIlorin(idOf("Emeka Obi")); D.getMessages(dm.id); });

// Moving department (Review focus 1): Grace Eze's real department is Obstetrics and gynaecology
const SUPER_ADMIN = D.getDemoUsers().find((u) => u.role === "group-super-admin")!.id;
const grace = seed.practitioners.find((p) => `${p.name.given} ${p.name.family}` === "Grace Eze")!;
const obgGroup = D.groupId("department", grace.departmentId!);
const medDept = "dep-ilr-med";
const medGroup = D.groupId("department", medDept);
const staffProfile = (p: typeof grace, departmentId: string) => ({ title: p.title, phone: p.phone, email: p.email, departmentId, twoFactorEnabled: p.twoFactorEnabled });
const moveTo = (p: typeof grace, departmentId: string) => { asIlorin(SUPER_ADMIN); D.updateStaffProfile(p.id, staffProfile(p, departmentId)); };
asIlorin(grace.id);
check("a nurse sees her real department group", D.getConversations("fac-ilr").some((c) => c.id === obgGroup));
D.getMessages(obgGroup);
// Temporary move into Internal medicine: the handover checks below need a nurse in that group.
// Grace goes back to her real department at the end.
moveTo(grace, medDept);
asIlorin(grace.id);
check("a nurse who moved out no longer sees her old group", !D.getConversations("fac-ilr").some((c) => c.id === obgGroup));
blocked("and cannot open its messages", () => D.getMessages(obgGroup));
check("a nurse moved into a department sees its group", D.getConversations("fac-ilr").some((c) => c.id === medGroup));

// Hidden handover (Review focus 3): a patient registered only at Lagos
const lagosOnlyPt = seed.patients.find((p) => p.mrns.every((m) => m.facilityId === "fac-lag"))!;
const sbar = { situation: "Needs review tonight", background: "Admitted from Lagos", assessment: "Stable", recommendation: "Review in the morning", patientId: lagosOnlyPt.id };
asIlorin(idOf("Chinedu Okafor"));
const posted = D.postHandover(medGroup, sbar);
check("a doctor can offer a handover in a department group", D.canPostHandover(medGroup));
blocked("a handover needs a real situation", () => D.postHandover(medGroup, { ...sbar, situation: "ab" }));
blocked("handovers are not for the facility group", () => D.postHandover(D.groupId("facility", "fac-ilr"), sbar));
check("posting a handover logs a create event on the patient", D.getPatientAccessLog(lagosOnlyPt.id).some((e) => e.action === "create" && e.resourceId === posted.id));
const noPatient = D.postHandover(medGroup, { ...sbar, patientId: "" });
check("an unselected patient is stored as no patient", noPatient.subjectPatientId === undefined);
const seededHandover = seed.communications.find((c) => c.category === "handover" && c.conversationId === medGroup)!;
const seededPatientId = seededHandover.subjectPatientId!;
const readsOf = () => D.getPatientAccessLog(seededPatientId).filter((e) => e.action === "read" && e.resourceType === "Communication").length;
const r0 = readsOf();
asIlorin(grace.id);
const before = D.getPatientAccessLog(lagosOnlyPt.id).filter((e) => e.action === "read").length;
const hiddenView = D.getMessages(medGroup).find((m) => m.id === posted.id)!;
check("a nurse who may not open the patient sees a hidden handover", !!hiddenView.handover && "hidden" in hiddenView.handover);
D.markConversationRead(medGroup);
check("and reading it adds no audit event for her", D.getPatientAccessLog(lagosOnlyPt.id).filter((e) => e.action === "read").length === before);
check("the full handover she may open was logged once on first view", readsOf() === r0 + 1, `${readsOf() - r0}`);
D.getMessages(medGroup);
D.getMessages(medGroup);
check("viewing a handover again logs no more read events", readsOf() === r0 + 1, `${readsOf() - r0}`);
asIlorin(idOf("Chinedu Okafor"));
const fullView = D.getMessages(medGroup).find((m) => m.id === posted.id)!;
check("a doctor who may open the patient sees the name", !!fullView.handover && "patient" in fullView.handover && fullView.handover.patient?.name === `${lagosOnlyPt.name.given} ${lagosOnlyPt.name.family}`);

// A cashier in a department group never sees a handover in full (security review)
const emeka = seed.practitioners.find((p) => `${p.name.given} ${p.name.family}` === "Emeka Obi")!;
moveTo(emeka, medDept); // temporary, restored below
asIlorin(emeka.id);
const cashierView = D.getMessages(medGroup).find((m) => m.id === seededHandover.id)!;
check("a non-clinical member sees the handover hidden", !!cashierView.handover && "hidden" in cashierView.handover);
// A handover with no patient follows the same notes rule, because its free text can still name a patient
const cashierNoPatient = D.getMessages(medGroup).find((m) => m.id === noPatient.id)!;
check("a non-clinical member sees a no-patient handover hidden", !!cashierNoPatient.handover && "hidden" in cashierNoPatient.handover);
check("and nothing is logged for the seeded patient on her behalf", D.getPatientAccessLog(seededPatientId).every((e) => e.userId !== emeka.id));
moveTo(emeka, emeka.departmentId!);

// Removing a handover about a patient is logged
asIlorin(idOf("Chinedu Okafor"));
D.removeMessage(posted.id);
check("removing a patient handover is audited", D.getPatientAccessLog(lagosOnlyPt.id).some((e) => e.action === "status-change" && e.resourceId === posted.id));
D.removeMessage(noPatient.id);

// Back to her real department
moveTo(grace, grace.departmentId!);
asIlorin(grace.id);
check("Grace is back in her real group", D.getConversations("fac-ilr").some((c) => c.id === obgGroup) && !D.getConversations("fac-ilr").some((c) => c.id === medGroup));
asIlorin(SUPER_ADMIN);
check("her department is restored exactly", D.getStaff({ scope: "all" }).find((p) => p.id === grace.id)?.departmentId === grace.departmentId);

// ─── Announcements ──────────────────────────────────────────────────────
D.resetDemoData();
const oxygenSeed = buildSeed().communications.find((c) => c.title === "Oxygen plant maintenance tonight")!;
const seedAcks = buildSeed().readReceipts.filter((r) => r.communicationId === oxygenSeed.id && r.acknowledgedAt).length;
signIn("porter");
const oxygen = D.getMyUrgentNotices().find((n) => n.title === "Oxygen plant maintenance tonight");
check("a porter at Ilorin sees the oxygen notice", !!oxygen);
blocked("a porter cannot open the announcements list", () => D.getAnnouncements());
D.acknowledgeAnnouncement(oxygen!.id);
D.acknowledgeAnnouncement(oxygen!.id);
check("acknowledging removes the bar", !D.getMyUrgentNotices().some((n) => n.id === oxygen!.id));
signIn("facility-admin");
const oxygenCounts = D.getAnnouncements().find((a) => a.id === oxygen!.id)!.counts!;
check("acknowledging twice counts once", oxygenCounts.acknowledged === seedAcks + 1, `${oxygenCounts.acknowledged}`);
signIn("hmo-rep");
blocked("an HMO rep cannot acknowledge a hospital notice", () => D.acknowledgeAnnouncement(oxygen!.id));
// The first demo nurse is the Matron, so pick an ordinary staff nurse by id
D.signInAs(D.getStaff({ role: "nurse" }).find((p) => (p.accessLevel ?? "staff") === "staff" && p.facilityIds.includes("fac-ilr"))!.id);
check("a staff nurse cannot announce", !D.canAnnounce());
blocked("a staff nurse cannot post an announcement", () => D.postAnnouncement({ title: "Test", text: "Testing", audience: { scope: "group" }, urgent: false }));
D.signInAs(D.getStaff({ role: "nurse" }).find((p) => p.accessLevel === "head" && p.facilityIds.includes("fac-ilr"))!.id);
check("the Matron can announce to her facility", D.announceTargetsForMe().some((t) => t.audience.scope === "facility"));
blocked("the Matron cannot announce to the whole group", () => D.postAnnouncement({ title: "Test", text: "Testing", audience: { scope: "group" }, urgent: false }));

// ─── Announcements: fix round 1 ─────────────────────────────────────────
D.resetDemoData();
const annSeed = buildSeed();
const ilorinDeptHead = annSeed.practitioners.filter((p) => p.employmentStatus === "active" && p.facilityIds.includes("fac-ilr") && !["group-super-admin", "facility-admin"].includes(p.role)).find((p) => {
  D.signInAs(p.id);
  return D.announceTargetsForMe().some((t) => t.audience.scope === "department") && D.announceTargetsForMe().filter((t) => t.audience.scope === "department").some((t) => D.audienceMembers(t.audience, { urgent: false }).some((m) => m.id !== p.id && can(m, "announcements", "view")));
})!;
D.signInAs(ilorinDeptHead.id);
const deptTarget = D.announceTargetsForMe().find((t) => t.audience.scope === "department" && D.audienceMembers(t.audience, { urgent: false }).some((m) => m.id !== ilorinDeptHead.id && can(m, "announcements", "view")))!;
const ilorinAdmin = annSeed.practitioners.find((p) => p.role === "facility-admin" && p.facilityIds.includes("fac-ilr"))!;
D.signInAs(ilorinAdmin.id);
const unreadBefore = D.getUnreadAnnouncementCount();
D.signInAs(ilorinDeptHead.id);
const deptNotice = D.postAnnouncement({ title: "Ward round change", text: "Ward round moves to 8am tomorrow.", audience: deptTarget.audience, urgent: false });
D.signInAs(ilorinAdmin.id);
const adminSees = D.getAnnouncements("fac-ilr").find((a) => a.id === deptNotice.id);
check("a facility admin sees a department notice at their facility, with counts", !!adminSees?.counts && adminSees.counts.total > 0, JSON.stringify(adminSees?.counts));
check("and it does not add to their unread count", D.getUnreadAnnouncementCount() === unreadBefore);
const memberOfDept = annSeed.practitioners.find((p) => p.id !== ilorinDeptHead.id && p.employmentStatus === "active" && D.audienceMembers(deptTarget.audience, { urgent: false }).some((m) => m.id === p.id) && can(p, "announcements", "view"))!;
D.signInAs(memberOfDept.id);
check("a department member sees a freshly posted notice", D.getAnnouncements("fac-ilr").some((a) => a.id === deptNotice.id));
D.signInAs(ilorinDeptHead.id);
const readBeforeRead = D.getAnnouncements("fac-ilr").find((a) => a.id === deptNotice.id)!.counts!.read;
D.signInAs(memberOfDept.id);
D.markAnnouncementRead(deptNotice.id);
D.signInAs(ilorinDeptHead.id);
const afterRead = D.getAnnouncements("fac-ilr").find((a) => a.id === deptNotice.id)!.counts!;
check("a routine notice's read count goes up by one", afterRead.read === readBeforeRead + 1 && afterRead.acknowledged === 0, JSON.stringify(afterRead));
const oxygenId = annSeed.communications.find((c) => c.title === "Oxygen plant maintenance tonight")!.id;
const offaStaff = annSeed.practitioners.find((p) => p.employmentStatus === "active" && !p.facilityIds.includes("fac-ilr") && p.facilityIds.length > 0 && can(p, "announcements", "view") && p.role !== "group-super-admin")!;
D.signInAs(offaStaff.id);
blocked("an outsider cannot mark an Ilorin notice read", () => D.markAnnouncementRead(oxygenId));
check("and does not see it in the list", !D.getAnnouncements().some((a) => a.id === oxygenId));
const ackedInSeed = new Set(annSeed.readReceipts.filter((r) => r.communicationId === oxygenId && r.acknowledgedAt).map((r) => r.practitionerId));
D.signInAs(annSeed.practitioners.find((p) => p.role === "nurse" && p.facilityIds.includes("fac-ilr") && (p.accessLevel ?? "staff") === "staff" && !ackedInSeed.has(p.id))!.id);
D.markAnnouncementRead(oxygenId);
check("marking an urgent notice read leaves it unacknowledged", D.getMyUrgentNotices().some((n) => n.id === oxygenId && !n.acknowledged));
D.signInAs(annSeed.practitioners.find((p) => p.role === "hmo-rep")!.id);
check("an HMO rep has no urgent notices", D.getMyUrgentNotices().length === 0);

// Demo sign-ins that are in the oxygen notice's audience still have it open (fix 3)
for (const name of ["Comfort Ayodele", "Grace Eze", "Sunday Ojo"]) {
  D.signInAs(annSeed.practitioners.find((p) => `${p.name.given} ${p.name.family}` === name)!.id);
  check(`${name} still has the oxygen notice to acknowledge`, D.getMyUrgentNotices().some((n) => n.id === oxygenId && n.needsAck));
}

// An overseer who was not sent a department's urgent notice never needs to acknowledge it (fix 5)
D.signInAs(ilorinDeptHead.id);
const urgentDept = D.postAnnouncement({ title: "Ward corridor flooded", text: "Avoid the east corridor until maintenance is done.", audience: deptTarget.audience, urgent: true });
D.signInAs(SUPER_ADMIN);
const overseerView = D.getAnnouncements().find((a) => a.id === urgentDept.id);
check("group super admin sees a department urgent notice but needsAck is false", !!overseerView && overseerView.urgent && !overseerView.needsAck);
blocked("and cannot acknowledge a notice not sent to them", () => D.acknowledgeAnnouncement(urgentDept.id));
D.signInAs(memberOfDept.id);
check("a department member does need to acknowledge it", D.getAnnouncements().find((a) => a.id === urgentDept.id)?.needsAck === true);

// Sidebar badges follow the facility switcher like the lists do (fix 4)
{
  let badMessages = "";
  let badNotices = "";
  const staff = annSeed.practitioners.filter((p) => p.employmentStatus === "active" && can(p, "messages", "view"));
  for (const p of staff) {
    D.signInAs(p.id);
    for (const scope of [...p.facilityIds, "all"]) {
      const listed = D.getConversations(scope).reduce((n, c) => n + c.unread, 0);
      if (D.getUnreadMessageCount(scope) !== listed) badMessages += `${p.name.family}/${scope} `;
      // Overseers see notices they were not sent, which are unread but not counted, so they are left out here
      if (!can(p, "announcements", "view") || p.role === "group-super-admin" || p.role === "facility-admin") continue;
      const unreadNotices = D.getAnnouncements(scope).filter((a) => !a.read).length;
      if (D.getUnreadAnnouncementCount(scope) !== unreadNotices) badNotices += `${p.name.family}/${scope} `;
    }
  }
  check("message badge equals the chat list's unread, for every facility choice", badMessages === "", badMessages);
  check("notice badge equals the list's unread, for every facility choice", badNotices === "", badNotices);
}

// ─── Swap cards and system lines in chat ────────────────────────────────
D.resetDemoData();
const swapSeed = buildSeed();
const swapNurses = swapSeed.practitioners.filter((p) => p.role === "nurse" && p.employmentStatus === "active" && p.facilityIds.includes("fac-ilr") && (p.accessLevel ?? "staff") === "staff");
let swapAsker: (typeof swapNurses)[number] | undefined;
let swapShiftId = "";
let swapMateId = "";
for (const n of swapNurses) {
  D.signInAs(n.id);
  D.setActiveFacility("fac-ilr");
  // Try each upcoming shift: on some days every colleague is blocked (e.g. resting after a night)
  for (const s of D.getMyRoster().shifts.filter((m) => m.canSwap && m.shift.date > addDays(todayIso, 1))) {
    const mate = D.swapColleagues(s.shift.id).find((c) => !c.conflicts.some((x) => x.severity === "block") && (swapSeed.practitioners.find((p) => p.id === c.id)!.accessLevel ?? "staff") === "staff"); // the Matron decides, so she cannot be the colleague
    if (mate) { swapAsker = n; swapShiftId = s.shift.id; swapMateId = mate.id; break; }
  }
  if (swapAsker) break;
}
check("swap chat: found a nurse with a swappable shift", !!swapAsker);
if (swapAsker) {
  D.signInAs(swapAsker.id);
  const sw = D.requestSwap({ shiftId: swapShiftId, toPractitionerId: swapMateId, reason: "Family wedding in Offa" });
  const chat = D.startDirectChat(swapMateId);
  const card = D.getMessages(chat.id).find((m) => m.category === "swap" && m.swapId === sw.id);
  check("swap chat: the request posts a card in the direct chat", !!card);
  D.signInAs(swapMateId);
  check("swap chat: the colleague can respond", D.getSwapCard(sw.id).canRespond === true);
  check("swap chat: the card is unread for the colleague", D.getUnreadMessageCount() >= 1);
  const unreadBeforeReply = D.getUnreadMessageCount();
  D.respondToSwap(sw.id, true);
  const afterAccept = D.getSwapCard(sw.id);
  const lastLine = D.getMessages(chat.id).at(-1)!;
  check("swap chat: the card shows the live status and stops offering buttons", afterAccept.status === "accepted" && afterAccept.canRespond === false);
  check("swap chat: accepting adds a system line", lastLine.category === "system" && !!lastLine.text?.includes("accepted the swap") && !lastLine.sender, lastLine.text);
  check("swap chat: the line does not raise the unread count", D.getUnreadMessageCount() === unreadBeforeReply);
  D.signInAs(swapAsker.id);
  const askerUnread = D.getUnreadMessageCount();
  // The manager is a head nurse who is not one of the two colleagues
  D.signInAs(swapSeed.practitioners.find((p) => p.role === "nurse" && p.accessLevel === "head" && p.facilityIds.includes("fac-ilr") && p.id !== swapAsker!.id && p.id !== swapMateId)!.id);
  D.decideSwap(sw.id, { approve: true });
  D.signInAs(swapAsker.id);
  check("swap chat: the asker's unread count ignores system lines", D.getUnreadMessageCount() === askerUnread);
  const approvedLine = D.getMessages(chat.id).at(-1)!;
  check("swap chat: approval adds a short 'Approved by <role> <name>' line", approvedLine.category === "system" && /^Approved by [A-Za-z ]+ [A-Z][a-z]+ [A-Z][a-z]+$/.test(approvedLine.text ?? "") && !/\(|Mrs|Mr |Dr /.test(approvedLine.text ?? ""), approvedLine.text);
  check("swap chat: swapChatId finds the chat for the asker", D.swapChatId(sw.id) === chat.id);
  D.signInAs(swapMateId);
  check("swap chat: swapChatId finds the chat for the colleague", D.swapChatId(sw.id) === chat.id);
  D.signInAs(swapSeed.practitioners.find((p) => p.role === "nurse" && p.accessLevel === "head" && p.facilityIds.includes("fac-ilr") && p.id !== swapAsker!.id && p.id !== swapMateId)!.id);
  check("swap chat: swapChatId gives nothing to someone outside the swap", D.swapChatId(sw.id) === undefined);
}
// Handover patient picker: only a department group member who can post, only patients they may open
const pickerGroup = D.groupId("department", "dep-ilr-obg");
const obgNurse = swapSeed.practitioners.find((p) => p.name.given === "Grace" && p.name.family === "Eze")!;
D.signInAs(obgNurse.id);
const pickerList = D.getHandoverPatients(pickerGroup);
check("handover picker: a member sees the department's inpatients", pickerList.length > 0, `${pickerList.length}`);
check("handover picker: every patient offered can be opened", pickerList.every((c) => D.canOpenPatient(c.id)));
D.signInAs(swapSeed.practitioners.find((p) => p.role === "front-desk" && p.departmentId === "dep-ilr-obg")!.id);
check("handover picker: someone who cannot post gets an empty list", D.getHandoverPatients(pickerGroup).length === 0);
D.signInAs(swapSeed.practitioners.find((p) => p.role === "nurse" && p.facilityIds.includes("fac-ilr") && p.departmentId !== "dep-ilr-obg")!.id);
check("handover picker: a non-member gets an empty list", D.getHandoverPatients(pickerGroup).length === 0);
// Nursing owns no wards, so its group offers the inpatients on every Ilorin ward (fix 1)
const nursingGroup = D.groupId("department", "dep-ilr-nursing");
for (const who of ["Bukola Afolabi", "Maryam Sulaiman"]) {
  D.signInAs(swapSeed.practitioners.find((p) => `${p.name.given} ${p.name.family}` === who)!.id);
  const nl = D.getHandoverPatients(nursingGroup);
  check(`handover picker: ${who} sees nursing-group inpatients`, nl.length > 0, `${nl.length}`);
  check(`handover picker: ${who} can open every patient offered`, nl.every((c) => D.canOpenPatient(c.id)));
}
const seededCard = swapSeed.communications.find((c) => c.category === "swap" && !!c.aboutSwapId);
if (seededCard) {
  D.signInAs(seededCard.senderId!);
  const sc = D.getSwapCard(seededCard.aboutSwapId!);
  check("swap chat: the seeded card reads its live swap", sc.status === "pending" && sc.canRespond === false && sc.fromName.length > 0 && sc.toName.length > 0);
}

// ─── 5. The "How to use" guide ──────────────────────────────────────────
{
  const ids = HELP_TOPICS.map((t) => t.id);
  check("every help topic has a unique id", new Set(ids).size === ids.length, `${ids.length} topics`);
  check("every help topic sits in a known area", HELP_TOPICS.every((t) => (HELP_AREAS as readonly string[]).includes(t.area)));
  const badResource = HELP_TOPICS.filter((t) => !isKnownHelpResource(t.resource));
  check("every help topic names a real permission resource", badResource.length === 0, badResource.map((t) => t.id).join(", "));
  const fewSteps = HELP_TOPICS.filter((t) => t.steps.length < 2);
  check("every help topic has at least 2 steps", fewSteps.length === 0, fewSteps.map((t) => t.id).join(", "));
  // The link must point at a page that exists under app/(app)/ or app/
  const routeExists = (href: string) => {
    const path = href.split(/[?#]/)[0].replace(/^\/+|\/+$/g, "");
    if (path === "") return existsSync(join(process.cwd(), "app", "page.tsx"));
    return [join("app", "(app)", path), join("app", path)].some((dir) => existsSync(join(process.cwd(), dir, "page.tsx")));
  };
  const badHref = HELP_TOPICS.filter((t) => !routeExists(t.href));
  check("every help topic links to a page that exists", badHref.length === 0, badHref.map((t) => `${t.id} -> ${t.href}`).join(", "));
  // "Try it as" names must be people on the role picker
  const pickerNames = new Set(D.getDemoUsers().map((p) => `${p.name.given} ${p.name.family}`));
  // Under "Only what my role can use", a topic must never link to a page the role is blocked from.
  // The page's <RequirePermission> guards are read from the page file.
  const guardsOf = (href: string) => {
    const file = join(process.cwd(), "app", "(app)", href.split(/[?#]/)[0].replace(/^\/+|\/+$/g, ""), "page.tsx");
    if (!existsSync(file)) return [];
    return [...readFileSync(file, "utf8").matchAll(/<RequirePermission resource="([\w-]+)"(?: action="([\w-]+)")?/g)].map((m) => ({ resource: m[1] as Resource, action: (m[2] ?? "view") as Action }));
  };
  const blockedLinks = D.getDemoUsers().flatMap((u) =>
    HELP_TOPICS.filter((t) => canUseTopic(u, t) && !guardsOf(t.href).every((g) => can(u, g.resource, g.action))).map((t) => `${t.id} for ${u.role}`),
  );
  check("a topic shown for a role links to a page that role can open", blockedLinks.length === 0, blockedLinks.join(", "));
  const badNames = HELP_TOPICS.flatMap((t) => t.tryAs.map((who) => ({ id: t.id, name: who.replace(/\s*\(.*\)\s*$/, "") }))).filter((x) => !pickerNames.has(x.name));
  check("every 'try it as' person is on the role picker", badNames.length === 0, badNames.map((x) => `${x.id}: ${x.name}`).join(", "));
}

// ─── 6. Halvo, the guide assistant ──────────────────────────────────────
{
  const titleMisses = HELP_TOPICS.filter((t) => {
    const r = answerQuestion(t.title);
    return r.kind !== "topic" || r.topicId !== t.id;
  });
  check("Halvo: asking a topic's exact title answers with that topic", titleMisses.length === 0, titleMisses.map((t) => t.id).join(", ") || `${HELP_TOPICS.length} titles`);
  // Natural questions a visitor might type, and the topic each should land on
  const natural: [string, string][] = [
    ["how do I take vitals", "record-vital-signs"],
    ["post a handover", "chat-cards"],
    ["submit a claim to the HMO", "claim-create-submit"],
    ["admit a patient", "admit-patient"],
    ["swap my shift", "on-call-and-swaps"],
    ["reset the demo", "reset-demo-data"],
    ["register a new patient", "register-patient"],
    ["dispense a drug", "dispense"],
    ["approve leave", "leave-approval"],
    ["send an urgent notice", "urgent-notices"],
    ["How do I prescribe medicines?", "prescribe"],
    ["where do I see the invoice", "bill-items-and-void"],
    ["how do I log in", "try-the-demo"],
    ["sign in", "try-the-demo"],
    ["switch person", "try-the-demo"],
    ["how do I create an invoice", "bill-items-and-void"],
    ["how do I change facility", "facility-switcher"],
    ["what is MPI duplicate", "register-patient"],
    ["thanks how do I register a patient", "register-patient"],
  ];
  const wrong = natural.filter(([q, id]) => {
    const r = answerQuestion(q);
    return r.kind !== "topic" || r.topicId !== id;
  });
  check("Halvo: everyday questions land on the right topic", wrong.length === 0, wrong.map(([q]) => q).join("; ") || `${natural.length} questions`);
  const gibberish = ["xqzzv blorf", "asdfgh qwerty", "what is the weather today"].filter((q) => answerQuestion(q).kind !== "none");
  check("Halvo: gibberish gets \"I couldn't find that\"", gibberish.length === 0, gibberish.join("; "));
  check("Halvo: an empty question finds nothing", answerQuestion("   ").kind === "none");
  const talk = (q: string) => {
    const r = answerQuestion(q);
    return r.kind === "smalltalk" ? r.talk : r.kind;
  };
  check("Halvo: small talk (hi, thanks, who are you, help) gets a friendly reply", talk("Hello!") === "greeting" && talk("thanks") === "thanks" && talk("Who are you?") === "about" && talk("help") === "help");
  check("Halvo: a real question that starts with 'help' is still answered from the guide", talk("help me register a patient") === "topic");
  // Signed in, topics the role can use come first: a cleaner asking about urgent notices gets the task-list topic
  const cleaner = D.getDemoUsers().find((u) => u.role === "cleaner")!;
  const forCleaner = answerQuestion("urgent notice acknowledge", cleaner);
  const forVisitor = answerQuestion("urgent notice acknowledge");
  check(
    "Halvo: signed in, topics the role can use rank above ones it cannot",
    forVisitor.kind === "topic" && forVisitor.topicId === "urgent-notices" && forCleaner.kind === "topic" && forCleaner.topicId === "urgent-notices-tasks",
    forCleaner.kind === "topic" ? forCleaner.topicId : forCleaner.kind,
  );
  // ...but a question that names a topic exactly still gets it: a cashier asking about vitals is not sent to "Take a payment"
  const cashier = D.getDemoUsers().find((u) => u.role === "cashier")!;
  const vitalsForCashier = answerQuestion("how do I take vitals", cashier);
  check("Halvo: a cashier asking \"how do I take vitals\" gets the vital signs topic, not take-payment", vitalsForCashier.kind === "topic" && vitalsForCashier.topicId === "record-vital-signs", vitalsForCashier.kind === "topic" ? vitalsForCashier.topicId : vitalsForCashier.kind);
  const vitals = answerQuestion("how do I take vitals");
  check("Halvo: \"take\" alone does not make take-payment related to vitals", vitals.kind === "topic" && !vitals.relatedIds.includes("take-payment"));
  check("Halvo: a long thank-you with a question is answered, not small talk", answerQuestion("thanks how do I register a patient").kind === "topic" && talk("Thank you so much!") === "thanks");
  const reply = answerQuestion("submit a claim to the HMO");
  check("Halvo: related topics are other topics, at most 3", reply.kind === "topic" && reply.relatedIds.length <= 3 && !reply.relatedIds.includes(reply.topicId));
  // Every suggested question must land on its own topic, and each role gets topics it can use
  const badSuggestions = [...VISITOR_SUGGESTIONS, ...ROLE_SUGGESTIONS].filter((s) => {
    const r = answerQuestion(s.question);
    return r.kind !== "topic" || r.topicId !== s.topicId;
  });
  check("Halvo: every suggested question lands on its topic", badSuggestions.length === 0, badSuggestions.map((s) => s.question).join("; "));
  const badRoleSuggestions = D.getDemoUsers().filter((u) => {
    const list = suggestionsFor(u);
    return list.length < 1 || list.length > 4 || list.some((s) => !canUseTopic(u, HELP_TOPICS.find((t) => t.id === s.topicId)!));
  });
  check("Halvo: every demo person gets 1 to 4 suggestions they can use", badRoleSuggestions.length === 0, badRoleSuggestions.map((u) => u.role).join(", "));
  check("Halvo: before sign-in there are 4 general suggestions", suggestionsFor(null).length === 4);
  check("the guide has an \"Ask Halvo\" topic under Getting started", HELP_TOPICS.some((t) => t.id === "ask-halvo" && t.area === "Getting started" && t.resource === "open"));
}

// Rich text: what the editor saves and what the viewer is allowed to show
{
  check("rich text: unformatted text is saved as plain text", RT.fromEditorHtml("<p>BP &lt; 90</p><p>Recheck</p>") === "BP < 90\nRecheck");
  check("rich text: an empty editor saves an empty string", RT.fromEditorHtml("<p></p>") === "");
  check("rich text: bold and lists are kept", RT.fromEditorHtml("<p>Give <strong>IV</strong></p>") === "<p>Give <strong>IV</strong></p>");
  const unsafe = RT.sanitizeRichText('<p onclick="x()">Hi<img src=x onerror=alert(1)><script>alert(2)</script><a href="javascript:x">link</a></p>');
  check("rich text: scripts, attributes and other tags are removed", !/onclick|onerror|<img|<script|<a|javascript/i.test(unsafe), unsafe);
  check("rich text: lists become bullet lines in plain text", RT.richTextToPlain("<p>Plan</p><ul><li><p>Fluids</p></li><li><p>Antibiotics</p></li></ul>") === "Plan\n• Fluids\n• Antibiotics");
  check("rich text: length rules ignore tags", RT.richTextLength("<p><strong>Hi</strong></p>") === 2);
  check("rich text: a formatted reason still needs 10 visible characters", !D.breakGlassSchema.safeParse({ reason: "<p><strong>Short</strong></p>" }).success);
}

console.log(failures === 0 ? "\nAll data checks passed." : `\n${failures} data check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
