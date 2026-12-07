/**
 * The guided journey: one story patient (Tajudeen Lawal, NHIA, Ilorin) through
 * registration → triage → consultation → lab → pharmacy → billing → NHIA claim.
 *
 * Each step's status is worked out from the real records, so the page moves on
 * as you do the work in each module. It shows only where things are, not the
 * clinical details, so any signed-in role can follow the guide.
 */
import type { ID, RoleId } from "@/lib/types";
import { STORY } from "@/lib/seed/patients";
import { ROLE_LABELS } from "@/lib/permissions";
import { formatNairaWhole } from "@/lib/utils/money";
import { lagosDate } from "@/lib/utils/time";
import { mrnAt, patientName } from "./patients";
import { activeOnly, findRecord, listRecords } from "./records";
import { getSession, requireUser, setActiveFacility, signInAs } from "./session";
import { getDemoUsers, staffName } from "./staff";

export type JourneyStepKey = "register" | "triage" | "consult" | "lab" | "pharmacy" | "billing" | "claim";

export interface JourneyStep {
  key: JourneyStepKey;
  title: string;
  /** What happens in this step, in plain words */
  what: string;
  /** Live state, e.g. "2 tests signed off" */
  detail: string;
  status: "done" | "now" | "waiting";
  role: RoleId;
  roleLabel: string;
  /** The person you become when you press "Go as …" */
  actorId?: ID;
  actorName?: string;
  href: string;
}

export interface Journey {
  patientId: ID;
  patientName: string;
  mpiId: string;
  mrn?: string;
  payerName?: string;
  encounterId?: ID;
  steps: JourneyStep[];
}

const FACILITY = "fac-ilr";

/** A demo account for this role that works at the journey's facility. */
function demoFor(role: RoleId) {
  return getDemoUsers().find((u) => u.role === role && u.facilityIds.includes(FACILITY)) ?? getDemoUsers().find((u) => u.role === role);
}

export function getJourney(): Journey {
  requireUser();
  const patient = findRecord("patients", STORY.TAJUDEEN);
  if (!patient) throw new Error("The journey patient is missing. Reset the demo data to bring them back.");
  const today = lagosDate();
  const encounters = activeOnly(listRecords("encounters"))
    .filter((e) => e.patientId === patient.id && e.facilityId === FACILITY)
    .sort((a, b) => b.periodStart.localeCompare(a.periodStart));
  const visit = encounters.find((e) => lagosDate(e.periodStart) === today) ?? encounters[0];
  const of = <T extends { encounterId?: ID }>(rows: T[]) => (visit ? rows.filter((r) => r.encounterId === visit.id) : []);

  const appointment = of(activeOnly(listRecords("appointments")))[0];
  const vitals = of(activeOnly(listRecords("observations"))).filter((o) => o.category === "vital-signs");
  const conditions = of(activeOnly(listRecords("conditions")));
  const labs = of(activeOnly(listRecords("serviceRequests"))).filter((r) => r.category === "laboratory" && r.stage !== "cancelled");
  const scripts = of(activeOnly(listRecords("medicationRequests"))).filter((m) => m.requestStatus !== "cancelled");
  const invoice = of(activeOnly(listRecords("invoices"))).find((i) => i.invoiceStatus !== "void");
  const claim = invoice ? activeOnly(listRecords("claims")).find((c) => c.invoiceId === invoice.id && c.claimStatus !== "rejected") : undefined;
  const coverage = activeOnly(listRecords("coverages")).find((c) => c.patientId === patient.id && c.coverageStatus === "active");
  const payer = coverage ? findRecord("payers", coverage.payerId) : undefined;
  const finished = visit?.encounterStatus === "finished";
  const doctor = visit?.practitionerId ? findRecord("practitioners", visit.practitionerId) : undefined;
  const hmoRep = activeOnly(listRecords("practitioners")).find((p) => p.role === "hmo-rep" && p.payerId === coverage?.payerId && p.employmentStatus === "active");

  const labsDone = labs.length > 0 && labs.every((l) => l.stage === "authorised");
  const dispensed = scripts.length > 0 && scripts.every((m) => m.dispenseStatus === "dispensed");
  const paid = !!invoice && finished && invoice.paidKobo >= invoice.patientShareKobo;
  const claimed = claim && ["approved", "paid"].includes(claim.claimStatus);

  const raw: Omit<JourneyStep, "status" | "roleLabel" | "actorName">[] = [
    {
      key: "register", role: "front-desk", href: `/patients/${patient.id}`,
      title: "Registration",
      what: "Front desk finds him by name, date of birth and phone, so no duplicate is made. One group ID across the group, and an MRN for Ilorin. His NHIA cover is on file.",
      detail: `Group ID ${patient.mpiId}${mrnAt(patient, FACILITY) ? `, MRN ${mrnAt(patient, FACILITY)}` : ""}${coverage ? `, ${payer?.name ?? "HMO"} ${coverage.enrolleeId}` : ""}`,
    },
    {
      key: "triage", role: "nurse", href: "/queue",
      title: "Check-in and triage",
      what: "He is checked in to the queue. The nurse takes his blood pressure, weight and other vital signs before he sees the doctor.",
      detail: vitals.length ? `Checked in${appointment?.queueNumber ? ` as number ${appointment.queueNumber}` : ""}; vital signs recorded` : appointment ? "Checked in, vital signs not yet taken" : "Not checked in today",
    },
    {
      key: "consult", role: "doctor", href: visit ? `/consultation/${visit.id}` : "/queue", actorId: doctor?.id,
      title: "Consultation",
      what: "The doctor writes a SOAP note, records the ICD-10 diagnoses, orders lab tests and prescribes. A second amlodipine raises a duplicate-drug warning.",
      detail: finished ? "Visit finished" : visit?.soap?.assessment ? `${conditions.length} diagnoses, ${labs.length} lab tests, ${scripts.length} prescriptions so far` : "Waiting to see the doctor",
    },
    {
      key: "lab", role: "lab-scientist", href: "/lab",
      title: "Laboratory",
      what: "The lab collects the sample, enters each result with its LOINC code and normal range, and signs it off. Abnormal results are flagged.",
      detail: labs.length === 0 ? "No tests ordered yet" : `${labs.filter((l) => l.stage === "authorised").length} of ${labs.length} tests signed off`,
    },
    {
      key: "pharmacy", role: "pharmacist", href: "/pharmacy",
      title: "Pharmacy",
      what: "The pharmacist checks the prescription and dispenses from the batch that expires first. Stock goes down and the drugs go on the bill.",
      detail: scripts.length === 0 ? "No prescriptions yet" : `${scripts.filter((m) => m.dispenseStatus === "dispensed").length} of ${scripts.length} medicines dispensed`,
    },
    {
      key: "billing", role: "cashier", href: invoice ? `/billing/${invoice.id}` : "/billing",
      title: "Billing",
      what: "Every charge from the visit is already on one bill, split between what NHIA pays and what he pays. The cashier takes his share and prints a receipt.",
      detail: invoice ? `He pays ${formatNairaWhole(invoice.patientShareKobo)} (paid ${formatNairaWhole(invoice.paidKobo)}); ${payer?.name ?? "the HMO"} pays ${formatNairaWhole(invoice.insuranceShareKobo)}` : "No bill yet",
    },
    {
      key: "claim", role: "cashier", href: claim ? `/insurance/claims/${claim.id}` : "/insurance",
      title: `${payer?.name ?? "HMO"} claim`,
      what: `The claim is built from the bill with the ICD-10 codes, then submitted. ${hmoRep ? staffName(hmoRep) : "The HMO officer"} reviews it (approve, query or reject) and it is marked paid.`,
      detail: claim ? `Claim ${claim.claimNumber} is ${claim.claimStatus}` : finished ? "Ready to create from the bill" : "Waits until the visit is finished",
      actorId: claim && claim.claimStatus === "submitted" ? hmoRep?.id : undefined,
    },
  ];
  const done: Record<JourneyStepKey, boolean> = {
    register: true,
    triage: vitals.length > 0,
    consult: finished,
    lab: labsDone,
    pharmacy: dispensed,
    billing: paid,
    claim: !!claimed,
  };
  const firstOpen = raw.find((s) => !done[s.key])?.key;
  const steps: JourneyStep[] = raw.map((s) => {
    const actor = s.actorId ? findRecord("practitioners", s.actorId) : demoFor(s.role);
    return {
      ...s,
      status: done[s.key] ? "done" : s.key === firstOpen ? "now" : "waiting",
      actorId: actor?.id,
      actorName: actor ? staffName(actor) : undefined,
      role: actor?.role ?? s.role,
      roleLabel: ROLE_LABELS[actor?.role ?? s.role],
    };
  });
  return { patientId: patient.id, patientName: patientName(patient), mpiId: patient.mpiId, mrn: mrnAt(patient, FACILITY), payerName: payer?.name, encounterId: visit?.id, steps };
}

/** Become the person for a step, looking at the journey's facility. */
export function actAsForJourney(practitionerId: ID): void {
  signInAs(practitionerId);
  const session = getSession();
  if (session && session.activeFacility !== FACILITY) {
    try {
      setActiveFacility(FACILITY);
    } catch {
      // This person does not work in Ilorin: stay on their own facility
    }
  }
}
