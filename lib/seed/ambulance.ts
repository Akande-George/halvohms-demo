/**
 * The ambulance service: dispatchers, paramedics, EMTs and drivers, the
 * fleet, and calls in every state (live, waiting, handed over, closed at the
 * scene, cancelled). Fixed details, no random numbers, so nothing else in the
 * seed moves.
 */
import type { AmbulanceTrip, CrewRole, Gender, ID, ISODateTime, RoleId } from "@/lib/types";
import { pad } from "@/lib/utils/ids";
import { daysAgo, stamp, type SeedContext } from "./context";
import { dep, FAC } from "./organisation";
import { emailDomain } from "./profile";

type StaffPlan = [given: string, family: string, gender: Gender, role: RoleId, title: string, facility: ID, phone: string, prefix: string];

const STAFF: StaffPlan[] = [
  ["Morenike", "Akinwande", "female", "dispatcher", "Ambulance dispatcher", FAC.ILR, "+2348034417726", "Mrs"],
  ["Abdulrahman", "Salami", "male", "paramedic", "Senior paramedic", FAC.ILR, "+2348062250913", "Mr"],
  ["Chiamaka", "Okafor", "female", "paramedic", "Paramedic", FAC.ILR, "+2348135508842", "Ms"],
  ["Femi", "Adeyemi", "male", "emt", "Emergency medical technician", FAC.ILR, "+2347039912284", "Mr"],
  ["Rukayat", "Bello", "female", "emt", "Emergency medical technician", FAC.ILR, "+2348026671340", "Mrs"],
  ["Godwin", "Edet", "male", "ambulance-driver", "Ambulance driver", FAC.ILR, "+2348057723315", "Mr"],
  ["Ibrahim", "Yakubu", "male", "ambulance-driver", "Ambulance driver", FAC.ILR, "+2348093318027", "Mr"],
  ["Tunde", "Alabi", "male", "ambulance-driver", "Ambulance driver", FAC.ILR, "+2347064409952", "Mr"],
  ["Ngozi", "Eze-Williams", "female", "dispatcher", "Ambulance dispatcher", FAC.LAG, "+2348021187763", "Mrs"],
  ["Olumide", "Coker", "male", "paramedic", "Paramedic", FAC.LAG, "+2348148836210", "Mr"],
  ["Halima", "Garba", "female", "emt", "Emergency medical technician", FAC.LAG, "+2348077790415", "Ms"],
  ["Emeka", "Nwosu", "male", "ambulance-driver", "Ambulance driver", FAC.LAG, "+2348039945128", "Mr"],
  ["Adebayo", "Ogundipe", "male", "emt", "Emergency medical technician", FAC.OFA, "+2348066612397", "Mr"],
  ["Saheed", "Olatunji", "male", "ambulance-driver", "Ambulance driver", FAC.OFA, "+2348104429973", "Mr"],
];

/** Ambulance staff. Called with the other staff so the role picker gets one sign-in per role. */
export function addAmbulanceStaff(ctx: SeedContext): void {
  for (const [given, family, gender, role, title, facility, phone, prefix] of STAFF) {
    const n = ctx.db.practitioners.length + 1;
    const hireDate = "2022-03-07";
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
      title,
      facilityIds: [facility],
      // Ambulance staff sit in the emergency department; the Offa clinic has none, so outpatients
      departmentId: dep(facility, facility === FAC.OFA ? "gopd" : "emer"),
      twoFactorEnabled: role === "paramedic" || role === "emt",
      employmentStatus: "active",
      hireDate,
    });
  }
}

const AMBULANCES: [facility: ID, number: number, plate: string, type: "ALS" | "BLS", outOfService?: string][] = [
  [FAC.ILR, 1, "KWL 512 XA", "ALS"],
  [FAC.ILR, 2, "KWL 734 XB", "ALS"],
  [FAC.ILR, 3, "KWL 209 YC", "BLS", "Brake pads being replaced"],
  [FAC.LAG, 1, "LSD 418 KJ", "ALS"],
  [FAC.LAG, 2, "EKY 337 GD", "BLS"],
  [FAC.OFA, 1, "OFA 116 AA", "BLS"],
];

export function seedAmbulanceService(ctx: SeedContext): void {
  // Only ambulance roles: the general staff list can have the same names
  const AMBULANCE_ROLES: RoleId[] = ["dispatcher", "paramedic", "emt", "ambulance-driver"];
  const staff = (given: string, family: string) => ctx.db.practitioners.find((p) => AMBULANCE_ROLES.includes(p.role) && p.name.given === given && p.name.family === family)!.id;
  const dispatcher = staff("Morenike", "Akinwande");
  const codeOf = (f: ID) => ctx.db.facilities.find((x) => x.id === f)!.code.split("-").pop()!;
  const minutesAgo = (m: number): ISODateTime => new Date(ctx.now.getTime() - m * 60_000).toISOString();
  const plus = (at: ISODateTime, m: number): ISODateTime => new Date(Date.parse(at) + m * 60_000).toISOString();

  // The fleet
  const ambulanceId: Record<string, ID> = {};
  AMBULANCES.forEach(([facility, number, plate, type, outOfService], i) => {
    const id = `ambv-${pad(i + 1, 4)}`;
    ambulanceId[`${facility}:${number}`] = id;
    ctx.db.ambulances.push({
      id,
      resourceType: "Ambulance",
      ...stamp(facility, "2024-01-15T08:00:00.000Z"),
      callSign: `${codeOf(facility)}-AMB-${number}`,
      plateNumber: plate,
      type,
      ambulanceStatus: outOfService ? "out-of-service" : "available",
      outOfServiceReason: outOfService,
    });
  });

  const counters: Record<ID, number> = {};
  const crew = (...members: [CrewRole, string, string][]) => members.map(([role, given, family]) => ({ role, practitionerId: staff(given, family) }));
  function addTrip(facility: ID, callAt: ISODateTime, trip: Omit<AmbulanceTrip, "id" | "resourceType" | "reference" | "facilityId" | "recordStatus" | "createdBy" | "createdAt" | "updatedBy" | "updatedAt">, by: ID = dispatcher): AmbulanceTrip {
    counters[facility] = (counters[facility] ?? 0) + 1;
    const last = trip.timeline[trip.timeline.length - 1]?.at ?? callAt;
    const record: AmbulanceTrip = {
      id: `ambt-${pad(ctx.db.ambulanceTrips.length + 1, 4)}`,
      resourceType: "AmbulanceTrip",
      reference: `AMB-${codeOf(facility)}-${pad(counters[facility], 4)}`,
      ...stamp(facility, callAt, by),
      updatedAt: last,
      ...trip,
    };
    ctx.db.ambulanceTrips.push(record);
    if (trip.ambulanceId && ["dispatched", "on-scene", "transporting", "arrived"].includes(trip.tripStatus)) {
      ctx.db.ambulances.find((a) => a.id === trip.ambulanceId)!.ambulanceStatus = "on-call";
    }
    return record;
  }

  // ── Ilorin ──
  // 1. Two days ago: hypoglycaemia treated at the scene, nobody taken in
  {
    const at = daysAgo(ctx, 2, "19:40");
    const c = crew(["emt", "Rukayat", "Bello"], ["driver", "Tunde", "Alabi"]);
    addTrip(FAC.ILR, at, {
      source: "hospital-line", callerName: "Mrs Funke Adio", callerPhone: "+2348033190482", address: "14 Oke-Odo Road, Tanke", landmark: "Opposite the mosque",
      complaint: "Diabetic father confused and sweating", priority: "amber", casualty: { name: "Rasheed Adio", gender: "male", approxAge: 68 },
      ambulanceId: ambulanceId[`${FAC.ILR}:2`], crew: c, tripStatus: "no-transport",
      timeline: [{ status: "awaiting-dispatch", at, by: dispatcher }, { status: "dispatched", at: plus(at, 3), by: dispatcher }, { status: "on-scene", at: plus(at, 16), by: c[1].practitionerId }, { status: "no-transport", at: plus(at, 48), by: c[0].practitionerId }],
      care: [
        { at: plus(at, 18), by: c[0].practitionerId, kind: "vitals", text: "BP 138/82, pulse 104, SpO2 97%, GCS 13/15", vitals: { systolic: 138, diastolic: 82, heartRate: 104, spo2: 97, gcs: 13 } },
        { at: plus(at, 20), by: c[0].practitionerId, kind: "treatment", text: "Blood glucose 2.4 mmol/L. Oral glucose gel given, then sweet tea once alert" },
        { at: plus(at, 40), by: c[0].practitionerId, kind: "vitals", text: "BP 132/80, pulse 88, GCS 15/15", vitals: { systolic: 132, diastolic: 80, heartRate: 88, gcs: 15 } },
      ],
      outcomeReason: "Low blood sugar corrected at home (glucose 6.8 after treatment). Fully alert; family to bring him to the diabetes clinic tomorrow.",
    });
  }

  // 2. Earlier today: brought in and handed over to the emergency team (linked to today's emergency visit)
  const emergency = ctx.db.encounters.find((e) => e.facilityId === FAC.ILR && e.class === "EMER" && e.periodStart >= daysAgo(ctx, 0, "00:01"));
  if (emergency) {
    const arrive = emergency.periodStart;
    const at = plus(arrive, -42);
    const c = crew(["paramedic", "Chiamaka", "Okafor"], ["driver", "Ibrahim", "Yakubu"]);
    const patient = ctx.db.patients.find((p) => p.id === emergency.patientId)!;
    addTrip(FAC.ILR, at, {
      source: "112", callerName: `${patient.name.given} ${patient.name.family}`, callerPhone: patient.phone, address: patient.address.line, complaint: emergency.reason,
      priority: "amber", patientId: patient.id, casualty: { name: `${patient.name.given} ${patient.name.family}`, gender: patient.gender },
      ambulanceId: ambulanceId[`${FAC.ILR}:2`], crew: c, tripStatus: "handed-over",
      timeline: [{ status: "awaiting-dispatch", at, by: dispatcher }, { status: "dispatched", at: plus(at, 2), by: dispatcher }, { status: "on-scene", at: plus(at, 15), by: c[1].practitionerId }, { status: "transporting", at: plus(at, 27), by: c[1].practitionerId }, { status: "arrived", at: plus(at, 41), by: c[1].practitionerId }, { status: "handed-over", at: plus(at, 44), by: c[0].practitionerId }],
      care: [{ at: plus(at, 18), by: c[0].practitionerId, kind: "vitals", text: "BP 124/78, pulse 112, RR 24, SpO2 93%, temp 38.6°C", vitals: { systolic: 124, diastolic: 78, heartRate: 112, respiratoryRate: 24, spo2: 93, temperature: 38.6 } }, { at: plus(at, 20), by: c[0].practitionerId, kind: "treatment", text: "Oxygen 4 L/min by nasal prongs" }],
      handover: { at: plus(at, 44), by: c[0].practitionerId, encounterId: emergency.id, summary: "Unwell since yesterday, worse this morning. Fever and fast breathing, oxygen helped (SpO2 93% to 96%). No medicines given." },
    });
  }

  // 3. This morning: cancelled, the family drove him in
  {
    const at = daysAgo(ctx, 0, "08:05");
    addTrip(FAC.ILR, at, {
      source: "hospital-line", callerName: "Mr Yusuf Abdullahi", callerPhone: "+2348051146672", address: "Gaa-Akanbi, near the market", complaint: "Brother has chest pain",
      priority: "amber", casualty: { gender: "male", approxAge: 55 }, crew: [], tripStatus: "cancelled",
      timeline: [{ status: "awaiting-dispatch", at, by: dispatcher }, { status: "cancelled", at: plus(at, 6), by: dispatcher }],
      care: [], outcomeReason: "Caller rang back: neighbour drove him to the emergency department.",
    });
  }

  // 4. Live, red: road crash, crew at the scene now (the demo paramedic and driver are on it)
  {
    const at = minutesAgo(19);
    const c = crew(["paramedic", "Abdulrahman", "Salami"], ["emt", "Rukayat", "Bello"], ["driver", "Godwin", "Edet"]);
    addTrip(FAC.ILR, at, {
      source: "police", callerName: "Sgt. Musa Danladi (police)", callerPhone: "+2348039018845", address: "Ibrahim Taiwo Road, by the Post Office roundabout", landmark: "Beside the Unity bank",
      complaint: "Motorcycle and car crash. Okada rider on the ground, not answering", priority: "red", casualty: { gender: "male", approxAge: 30 },
      ambulanceId: ambulanceId[`${FAC.ILR}:1`], crew: c, tripStatus: "on-scene",
      timeline: [{ status: "awaiting-dispatch", at, by: dispatcher }, { status: "dispatched", at: plus(at, 2), by: dispatcher }, { status: "on-scene", at: plus(at, 11), by: c[2].practitionerId }],
      care: [
        { at: plus(at, 13), by: c[0].practitionerId, kind: "vitals", text: "BP 102/64, pulse 118, RR 26, SpO2 91%, GCS 11/15", vitals: { systolic: 102, diastolic: 64, heartRate: 118, respiratoryRate: 26, spo2: 91, gcs: 11 } },
        { at: plus(at, 15), by: c[1].practitionerId, kind: "treatment", text: "Cervical collar and spinal board. Scalp wound dressed, bleeding controlled" },
      ],
    });
  }

  // 5. Live, amber: waiting for an ambulance (for the dispatcher to send)
  {
    const at = minutesAgo(4);
    addTrip(FAC.ILR, at, {
      source: "hospital-line", callerName: "Mr Taofeek Lawal", callerPhone: "+2348066640217", address: "22 Olorunsogo Street, Sabo-Oke", landmark: "Behind the filling station",
      complaint: "Wife is 34 weeks pregnant and bleeding from below", priority: "amber", casualty: { name: "Bisola Lawal", gender: "female", approxAge: 29 },
      crew: [], tripStatus: "awaiting-dispatch", timeline: [{ status: "awaiting-dispatch", at, by: dispatcher }], care: [],
    });
  }

  // ── Lagos: live, an elderly man who fell, on the way to the scene ──
  {
    const lagosDispatcher = staff("Ngozi", "Eze-Williams");
    const at = minutesAgo(9);
    addTrip(
      FAC.LAG,
      at,
      {
        source: "hospital-line", callerName: "Mrs Adaeze Okonkwo", callerPhone: "+2348023347719", address: "5 Bayo Adeyemo Close, Lekki Phase 1",
        complaint: "Father (81) fell in the bathroom, cannot stand, pain in the right hip", priority: "amber", casualty: { gender: "male", approxAge: 81 },
        ambulanceId: ambulanceId[`${FAC.LAG}:1`], crew: crew(["paramedic", "Olumide", "Coker"], ["emt", "Halima", "Garba"], ["driver", "Emeka", "Nwosu"]), tripStatus: "dispatched",
        timeline: [{ status: "awaiting-dispatch", at, by: lagosDispatcher }, { status: "dispatched", at: plus(at, 3), by: lagosDispatcher }],
        care: [],
      },
      lagosDispatcher,
    );
  }
}
