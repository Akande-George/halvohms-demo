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
import { buildSeed } from "@/lib/seed";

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
check("at least 60 drugs", D.DRUGS.length >= 60, `${D.DRUGS.length}`);
check("at least 40 lab tests", D.LAB_TESTS.length >= 40, `${D.LAB_TESTS.length}`);
check("at least 20 ICD-10 codes", D.ICD10_CODES.length >= 20, `${D.ICD10_CODES.length}`);
check("6 HMOs and schemes", seed.payers.length >= 6, `${seed.payers.length}`);
const claimStatuses = new Set(seed.claims.map((c) => c.claimStatus));
check("claims in every status", ["draft", "submitted", "queried", "approved", "rejected", "paid"].every((s) => claimStatuses.has(s as never)), [...claimStatuses].join(", "));
check("no negative stock", seed.stockBatches.every((b) => b.quantity >= 0));

// ─── 2. One patient through the hospital ────────────────────────────────
const users = D.getDemoUsers();
check("a demo user for every role", users.length === 16, `${users.length}`);
const signIn = (role: string) => {
  D.signInAs(users.find((u) => u.role === role)!.id);
  if (D.getSession()!.activeFacility === "all") D.setActiveFacility("fac-ilr");
};

signIn("front-desk");
const patient = D.registerPatient({
  given: "Adaeze", family: "Nwankwo", gender: "female", birthDate: "1994-07-21", phone: "0809 555 1234",
  addressLine: "4 Unity Road", city: "Ilorin", state: "Kwara", consentTreatment: true,
});
check("registration gives an MPI id and an Ilorin MRN", /^MDH-\d+$/.test(patient.mpiId) && patient.mrns[0].mrn.startsWith("ILR-"), `${patient.mpiId} ${patient.mrns[0].mrn}`);
check("phone stored in +234 format", patient.phone === "+2348095551234");
check("duplicate check finds her again", D.findDuplicatePatients({ given: "Adaeze", family: "Nwankwo", birthDate: "1994-07-21" }).length === 1);
const doctor = users.find((u) => u.role === "doctor")!;
const { encounter, appointment } = D.walkIn({ patientId: patient.id, practitionerId: doctor.id, departmentId: doctor.departmentId!, reason: "Fever for 3 days" });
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
D.dispense(prescription.id);
check("dispensing reduces stock", D.availableQuantity("fac-ilr", "drug-al") === stockBefore - 1);

signIn("cashier");
const invoice = D.getInvoices({ patientId: patient.id }).find((i) => i.encounterId === encounter.id)!;
const codes = invoice.lines.map((l) => l.code);
check("invoice has consultation, lab test and drug", codes.includes("CONS-GP") && codes.includes(malariaTest.loinc) && codes.includes("drug-al"), invoice.lines.map((l) => l.description).join(", "));
D.recordPayment(invoice.id, { amountKobo: Math.floor(D.balanceDue(invoice) / 2), method: "pos" });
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
check("reset removes demo changes", D.getPatients({ search: "Adaeze" }).length === 0);
check("stored data fits in the browser", storageKb() < 4_000, `${storageKb()} KB`);

// ─── 4. Demo set up for the visitor's own hospital ──────────────────────
blocked("a one-letter hospital code is refused", () => D.setUpDemo({ name: "Lagoon Hospitals", code: "L" }));
check("hospital code is suggested from the name", D.suggestHospitalCode("Lagoon Hospitals") === "LAG" && D.suggestHospitalCode("St. Nicholas Hospital") === "SN");
D.setUpDemo({ name: "Lagoon Hospitals", code: "lh" });
const lagoon = D.getAllFacilities();
check("facilities are renamed after the hospital", lagoon.every((f) => f.name.startsWith("Lagoon Hospitals") && f.code.startsWith("LH-")), lagoon.map((f) => f.name).join(" | "));
check("seeded MPI ids use the hospital code", D.getPatients().every((p) => p.mpiId.startsWith("LH-")));
D.resetDemoData();
check("reset keeps the visitor's hospital", D.getHospitalProfile().name === "Lagoon Hospitals" && D.getAllFacilities()[0].code.startsWith("LH-"));

console.log(failures === 0 ? "\nAll data checks passed." : `\n${failures} data check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
