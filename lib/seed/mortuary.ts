/**
 * Deaths and the mortuary: two mortuary attendants and four deaths in
 * different states (released to the family, a coroner case waiting for the
 * police, a body ready to release, and a death this morning waiting to be
 * received). Fixed choices, no random numbers. Only patients with no other
 * history are used, so no other demo story changes.
 */
import type { CauseOfDeath, DeathRecord, Gender, ID, ISODateTime, MortuaryCase, Patient, RoleId } from "@/lib/types";
import { icd10 } from "@/lib/codes/icd10";
import { pad } from "@/lib/utils/ids";
import { formatDateTime } from "@/lib/utils/time";
import { daysAgo, stamp, type SeedContext } from "./context";
import { dep, FAC } from "./organisation";
import { STORY } from "./patients";
import { emailDomain } from "./profile";

const ATTENDANTS: [given: string, family: string, gender: Gender, facility: ID, phone: string, prefix: string][] = [
  ["Oladele", "Garuba", "male", FAC.ILR, "+2348036654821", "Mr"],
  ["Chukwudi", "Anyanwu", "male", FAC.LAG, "+2348098812743", "Mr"],
];

/** Mortuary attendants. Called with the other staff so the role picker gets a sign-in. */
export function addMortuaryStaff(ctx: SeedContext): void {
  for (const [given, family, gender, facility, phone, prefix] of ATTENDANTS) {
    const n = ctx.db.practitioners.length + 1;
    const hireDate = "2020-06-01";
    const role: RoleId = "mortuary-attendant";
    ctx.db.practitioners.push({
      id: `stf-${pad(n, 3)}`,
      resourceType: "Practitioner",
      ...stamp(facility, new Date(`${hireDate}T08:00:00Z`).toISOString()),
      staffNumber: `${ctx.profile.code}-${pad(n, 4)}`,
      name: { prefix, given, family },
      gender,
      phone,
      email: `${given.toLowerCase()}.${family.toLowerCase()}@${emailDomain(ctx.profile)}`,
      role,
      title: "Mortuary attendant",
      facilityIds: [facility],
      departmentId: dep(facility, "admin"),
      twoFactorEnabled: false,
      employmentStatus: "active",
      hireDate,
    });
  }
}

/**
 * Ilorin adults who are not admitted, have no visit or booking from today on,
 * no pending orders, claims or operations, and no other demo story. Marking
 * them as died then changes no queue, ward or story.
 */
function quietPatients(ctx: SeedContext): Patient[] {
  const today = daysAgo(ctx, 1, "23:59");
  const busy = new Set<ID>([
    ...Object.values(STORY),
    ...ctx.db.encounters.filter((e) => (e.hospitalisation && !e.hospitalisation.dischargedAt) || e.periodStart >= today).map((r) => r.patientId),
    ...ctx.db.appointments.filter((a) => a.start >= today || !["fulfilled", "cancelled", "noshow"].includes(a.appointmentStatus)).map((r) => r.patientId),
    ...ctx.db.serviceRequests.filter((r) => r.stage !== "authorised" && r.stage !== "cancelled").map((r) => r.patientId),
    ...ctx.db.claims.filter((c) => c.claimStatus !== "paid").map((r) => r.patientId),
    ...ctx.db.preAuthorisations.map((r) => r.patientId),
    ...ctx.db.theatreBookings.map((r) => r.patientId),
    ...ctx.db.pregnancies.map((r) => r.patientId),
    ...ctx.db.immunizations.map((r) => r.patientId),
    ...ctx.db.qualityCases.flatMap((r) => (r.patientId ? [r.patientId] : [])),
    ...ctx.db.ambulanceTrips.flatMap((r) => (r.patientId ? [r.patientId] : [])),
    ...ctx.db.injectionDoses.map((r) => r.patientId),
    ...ctx.db.patients.flatMap((p) => (p.motherId ? [p.motherId, p.id] : [])),
  ]);
  return ctx.db.patients.filter((p) => p.mrns.some((m) => m.facilityId === FAC.ILR) && !busy.has(p.id) && p.birthDate < "1990-01-01");
}

/** What recording a death does to old records: end visits still open and stop prescriptions. */
function closeOpenCare(ctx: SeedContext, patientId: ID, at: ISODateTime, by: ID): void {
  for (const e of ctx.db.encounters.filter((x) => x.patientId === patientId && x.encounterStatus !== "finished" && x.encounterStatus !== "cancelled")) {
    Object.assign(e, { encounterStatus: "finished", periodEnd: at, updatedAt: at, updatedBy: by });
  }
  for (const rx of ctx.db.medicationRequests.filter((x) => x.patientId === patientId && (x.requestStatus === "active" || x.requestStatus === "on-hold"))) {
    Object.assign(rx, { requestStatus: "cancelled", updatedAt: at, updatedBy: by });
  }
}

export function seedMortuary(ctx: SeedContext): void {
  const staffId = (given: string, family: string, role: RoleId) => ctx.db.practitioners.find((p) => p.role === role && p.name.given === given && p.name.family === family)?.id;
  const attendant = staffId("Oladele", "Garuba", "mortuary-attendant");
  const doctor = ctx.db.practitioners.find((p) => p.role === "doctor" && p.demoAccount && p.facilityIds.includes(FAC.ILR));
  const director = ctx.db.practitioners.find((p) => p.medicalDirectorOf === FAC.ILR);
  if (!attendant || !doctor || !director) return;
  const quiet = quietPatients(ctx);
  const cause = (code: string, interval?: string): CauseOfDeath => ({ code, display: icd10(code).display, interval });
  let certificate = 0;

  /** `signedAfter` hours later the Medical Director countersigns; leave it out to keep it waiting. */
  function addDeath(patient: Patient, diedAt: ISODateTime, d: Pick<DeathRecord, "place" | "causeChain" | "contributing" | "manner"> & { notes?: string }, signedAfter?: number): DeathRecord {
    certificate += 1;
    const record: DeathRecord = {
      id: `death-${pad(ctx.db.deathRecords.length + 1, 4)}`,
      resourceType: "DeathRecord",
      ...stamp(FAC.ILR, diedAt, doctor!.id),
      patientId: patient.id,
      diedAt,
      certifiedById: doctor!.id,
      coronerCase: d.manner !== "natural" || d.place === "brought-in-dead",
      certificateNumber: `MCCD-ILR-${diedAt.slice(0, 4)}-${pad(certificate, 4)}`,
      ...d,
      countersigned: signedAfter === undefined ? undefined : { by: director!.id, at: new Date(Math.min(Date.parse(diedAt) + signedAfter * 3_600_000, ctx.now.getTime())).toISOString() },
    };
    ctx.db.deathRecords.push(record);
    patient.deceased = { at: diedAt, deathRecordId: record.id };
    closeOpenCare(ctx, patient.id, diedAt, doctor!.id);
    ctx.db.documents.push({
      id: `doc-death-${pad(certificate, 3)}`,
      resourceType: "DocumentReference",
      ...stamp(FAC.ILR, diedAt, doctor!.id),
      patientId: patient.id,
      title: `Medical certificate of cause of death ${record.certificateNumber}`,
      kind: "death-certificate",
      body: [`Died: ${formatDateTime(diedAt)}`, ...record.causeChain.map((c, i) => `I(${"abcd"[i]}) ${c.display} [${c.code}]${c.interval ? `, about ${c.interval}` : ""}`), ...record.contributing.map((c) => `II ${c.display} [${c.code}]`)].join("\n"),
    });
    return record;
  }
  /** A person first seen in the emergency department, registered at Ilorin. */
  function newPatient(at: ISODateTime, given: string, family: string, gender: Gender, birthDate: string, phone: string, line: string): Patient {
    const n = ctx.db.patients.length + 1;
    const patient: Patient = {
      id: `pat-${pad(n, 4)}`,
      resourceType: "Patient",
      ...stamp(FAC.ILR, at, doctor!.id),
      mpiId: `${ctx.profile.code}-${pad(100_000 + n * 7, 7)}`,
      mrns: [{ facilityId: FAC.ILR, mrn: `ILR-${pad(900 + n, 6)}`, assignedAt: at }],
      name: { given, family },
      gender,
      birthDate,
      phone,
      address: { line, city: "Ilorin", state: "Kwara", country: "NG" },
      maritalStatus: "unknown",
      allergies: [],
      active: true,
    };
    ctx.db.patients.push(patient);
    return patient;
  }
  function addCase(death: DeathRecord, space: string, admittedAt: ISODateTime, extra: Partial<MortuaryCase> = {}): void {
    ctx.db.mortuaryCases.push({
      id: `mrt-${pad(ctx.db.mortuaryCases.length + 1, 4)}`,
      resourceType: "MortuaryCase",
      ...stamp(FAC.ILR, admittedAt, attendant!),
      patientId: death.patientId,
      deathRecordId: death.id,
      tagNumber: `MRT-ILR-${pad(ctx.db.mortuaryCases.length + 1, 4)}`,
      space,
      admittedAt,
      property: "Clothing only",
      coronerHold: death.coronerCase,
      caseStatus: "in-mortuary",
      ...extra,
    });
  }

  // 1. Four days ago: pneumonia on the ward, embalmed, released to her son yesterday
  if (quiet[0]) {
    const died = daysAgo(ctx, 4, "05:20");
    const death = addDeath(quiet[0], died, { place: "ward", causeChain: [cause("J96.0", "6 hours"), cause("J18.9", "5 days")], contributing: [cause("E11.9", "12 years")], manner: "natural" }, 3);
    const released = daysAgo(ctx, 1, "11:00");
    addCase(death, "A1", daysAgo(ctx, 4, "06:30"), {
      property: "Gold wedding ring, wristwatch, clothing",
      embalmedAt: daysAgo(ctx, 3, "10:00"),
      caseStatus: "released",
      updatedAt: released,
      release: { at: released, by: attendant, collectorName: `Adewale ${quiet[0].name.family}`, relationship: "Son", phone: "+2348033347102", idType: "nin", idNumber: "41927760351", undertaker: "Peace Funeral Services, Ilorin" },
    });
  }

  // 2. Yesterday: brought in dead after a road crash. Coroner case, waiting for the police
  {
    const at = daysAgo(ctx, 1, "21:15");
    const unknown = newPatient(at, "Unknown", "male", "male", `${Number(at.slice(0, 4)) - 30}-01-01`, "+2348039018845", "Found at Asa Dam Road, by the flyover");
    const death = addDeath(unknown, at, { place: "brought-in-dead", causeChain: [cause("S06.9"), cause("V89.2")], contributing: [], manner: "accident", notes: "Brought in by the police. No identification on the body." }, 1);
    addCase(death, "A2", daysAgo(ctx, 1, "22:00"), { property: "Torn clothing, a Nokia phone (switched off), ₦2,300 cash" });
  }

  // 3. Late last night: heart attack on the ward. Ready for the family to collect
  if (quiet[1]) {
    const died = daysAgo(ctx, 1, "23:40");
    const death = addDeath(quiet[1], died, { place: "ward", causeChain: [cause("R57.0", "2 hours"), cause("I21.9", "1 day")], contributing: [cause("I10", "15 years")], manner: "natural" }, 6);
    addCase(death, "A3", daysAgo(ctx, 0, "06:10"), { property: "Reading glasses, clothing" });
  }

  // 4. This morning: brought to the emergency department with a stroke, died there. Waiting to be received
  {
    const died = daysAgo(ctx, 0, "07:50");
    const arrived = daysAgo(ctx, 0, "06:40");
    const alhaji = newPatient(arrived, "Sule", "Abubakar", "male", `${Number(died.slice(0, 4)) - 71}-03-12`, "+2348037742918", "14 Unity Road, Adewole");
    Object.assign(alhaji, { name: { prefix: "Alhaji", given: "Sule", family: "Abubakar" }, maritalStatus: "married" });
    addDeath(alhaji, died, { place: "emergency", causeChain: [cause("I46.9", "30 minutes"), cause("I64", "1 hour")], contributing: [cause("I10", "10 years")], manner: "natural" });
    ctx.db.workTasks.push({
      id: "task-death-0001",
      ...stamp(FAC.ILR, died, doctor.id),
      taskType: "porterage",
      description: `Take the body of ${alhaji.name.given} ${alhaji.name.family} to the mortuary`,
      location: "Emergency",
      taskStatus: "open",
      dueAt: daysAgo(ctx, 0, "09:00"),
    });
  }
}
