/**
 * 38 staff across every role and all three facilities, plus two HMO reps.
 * A few licences are deliberately expired or about to expire so the
 * licence alerts have something to show.
 */
import type { Gender, ID, Practitioner, Regulator, RoleId } from "@/lib/types";
import { LEVEL_EXTRAS, REGULATOR_BY_ROLE, requiresTwoFactor } from "@/lib/permissions";
import { pad } from "@/lib/utils/ids";
import { dateFromNow, nigerianPhone, stamp, type SeedContext } from "./context";
import { emailDomain } from "./profile";
import { dep, FAC } from "./organisation";
import { PAYER } from "./insurance";
import { addAmbulanceStaff } from "./ambulance";
import { addMortuaryStaff } from "./mortuary";
import { addMedicalDirectors } from "./medical-directors";

const ALL_FACILITIES = [FAC.ILR, FAC.LAG, FAC.OFA];

interface StaffPlan {
  prefix?: string;
  given: string;
  family: string;
  gender: Gender;
  role: RoleId;
  title: string;
  specialty?: string;
  facilities: ID[];
  department?: string;
  /** Days until the licence expires (negative = already expired) */
  licenceDays?: number;
  payerId?: ID;
  hiredYear: number;
  onLeave?: boolean;
}


const LICENCE_FORMAT: Record<Regulator, (n: number) => string> = {
  MDCN: (n) => `MDCN/R/${pad(n, 5)}`,
  NMCN: (n) => `RN ${pad(n, 6)}`,
  PCN: (n) => `PCN/${pad(n, 6)}`,
  MLSCN: (n) => `MLSCN/R/${pad(n, 5)}`,
  RRBN: (n) => `RRBN/${pad(n, 4)}`,
};

const PLANS: StaffPlan[] = [
  // ── Group level ──
  { given: "Halimat", family: "Bello-Abdulkadir", gender: "female", role: "group-super-admin", title: "Group chief operating officer", facilities: ALL_FACILITIES, department: "admin", hiredYear: 2019, prefix: "Mrs" },
  { given: "Funmilayo", family: "Adebayo", gender: "female", role: "hr-officer", title: "Group HR manager", facilities: ALL_FACILITIES, department: "hr", hiredYear: 2020, prefix: "Mrs" },

  // ── Ilorin main hospital ──
  { given: "Tunde", family: "Adeyemi", gender: "male", role: "facility-admin", title: "Hospital administrator", facilities: [FAC.ILR], department: "admin", hiredYear: 2019, prefix: "Mr" },
  { given: "Kehinde", family: "Oyelaran", gender: "male", role: "doctor", title: "Medical officer", facilities: [FAC.ILR], department: "gopd", licenceDays: 400, hiredYear: 2021, prefix: "Dr" },
  { given: "Aisha", family: "Abdullahi", gender: "female", role: "doctor", title: "Senior medical officer", facilities: [FAC.ILR], department: "emer", licenceDays: 20, hiredYear: 2020, prefix: "Dr" },
  { given: "Folasade", family: "Ogunbiyi", gender: "female", role: "specialist", title: "Consultant obstetrician and gynaecologist", specialty: "Obstetrics and gynaecology", facilities: [FAC.ILR], department: "obg", licenceDays: 300, hiredYear: 2019, prefix: "Dr" },
  { given: "Yusuf", family: "Lawal", gender: "male", role: "specialist", title: "Consultant general surgeon", specialty: "General surgery", facilities: [FAC.ILR], department: "surg", licenceDays: 250, hiredYear: 2019, prefix: "Dr" },
  { given: "Chinedu", family: "Okafor", gender: "male", role: "specialist", title: "Consultant physician", specialty: "Internal medicine", facilities: [FAC.ILR, FAC.LAG], department: "med", licenceDays: 180, hiredYear: 2020, prefix: "Dr" },
  { given: "Olumide", family: "Bankole", gender: "male", role: "specialist", title: "Consultant anaesthetist", specialty: "Anaesthesia", facilities: [FAC.ILR], department: "theatre", licenceDays: 330, hiredYear: 2021, prefix: "Dr" },
  { given: "Bukola", family: "Afolabi", gender: "female", role: "nurse", title: "Chief nursing officer", facilities: [FAC.ILR], department: "nursing", licenceDays: 500, hiredYear: 2019, prefix: "Mrs" },
  { given: "Maryam", family: "Sulaiman", gender: "female", role: "nurse", title: "Staff nurse", facilities: [FAC.ILR], department: "nursing", licenceDays: -10, hiredYear: 2022, prefix: "Miss" },
  { given: "Grace", family: "Eze", gender: "female", role: "nurse", title: "Nursing officer (midwife)", facilities: [FAC.ILR], department: "obg", licenceDays: 220, hiredYear: 2021, prefix: "Mrs" },
  { given: "Ibrahim", family: "Salihu", gender: "male", role: "pharmacist", title: "Chief pharmacist", facilities: [FAC.ILR], department: "pharm", licenceDays: 365, hiredYear: 2019, prefix: "Pharm" },
  { given: "Segun", family: "Akinola", gender: "male", role: "lab-scientist", title: "Chief medical laboratory scientist", facilities: [FAC.ILR], department: "lab", licenceDays: 150, hiredYear: 2019, prefix: "Mr" },
  { given: "Ngozi", family: "Nwachukwu", gender: "female", role: "radiographer", title: "Senior radiographer", facilities: [FAC.ILR], department: "rad", licenceDays: 75, hiredYear: 2020, prefix: "Mrs" },
  { given: "Ruqayyah", family: "Olatunji", gender: "female", role: "front-desk", title: "Records officer", facilities: [FAC.ILR], department: "admin", hiredYear: 2022, prefix: "Miss" },
  { given: "Emeka", family: "Obi", gender: "male", role: "cashier", title: "Cashier", facilities: [FAC.ILR], department: "finance", hiredYear: 2021, prefix: "Mr" },
  { given: "Musa", family: "Garba", gender: "male", role: "store-officer", title: "Store officer", facilities: [FAC.ILR], department: "stores", hiredYear: 2020, prefix: "Mr" },
  { given: "Patience", family: "Okon", gender: "female", role: "theatre-coordinator", title: "Perioperative nurse and theatre coordinator", facilities: [FAC.ILR], department: "theatre", licenceDays: 290, hiredYear: 2020, prefix: "Mrs" },
  { given: "Comfort", family: "Ayodele", gender: "female", role: "cleaner", title: "Environmental services assistant", facilities: [FAC.ILR], department: "nursing", hiredYear: 2021, prefix: "Mrs" },
  { given: "Sunday", family: "Ojo", gender: "male", role: "porter", title: "Porter", facilities: [FAC.ILR], department: "nursing", hiredYear: 2022, prefix: "Mr" },
  { given: "Abiodun", family: "Ajayi", gender: "male", role: "doctor", title: "House officer", facilities: [FAC.ILR], department: "med", licenceDays: 60, hiredYear: 2025, prefix: "Dr", onLeave: true },

  // ── Lagos sub hospital ──
  { given: "Adaeze", family: "Nwosu", gender: "female", role: "facility-admin", title: "Hospital administrator", facilities: [FAC.LAG], department: "admin", hiredYear: 2022, prefix: "Mrs" },
  { given: "Oluwaseun", family: "Bakare", gender: "male", role: "doctor", title: "Medical officer", facilities: [FAC.LAG], department: "gopd", licenceDays: 330, hiredYear: 2022, prefix: "Dr" },
  { given: "Zainab", family: "Mohammed", gender: "female", role: "specialist", title: "Consultant paediatrician", specialty: "Paediatrics", facilities: [FAC.LAG], department: "paed", licenceDays: 210, hiredYear: 2022, prefix: "Dr" },
  { given: "Blessing", family: "Etim", gender: "female", role: "nurse", title: "Nursing officer", facilities: [FAC.LAG], department: "med", licenceDays: 400, hiredYear: 2022, prefix: "Miss" },
  { given: "Temitope", family: "Adeleke", gender: "female", role: "nurse", title: "Staff nurse", facilities: [FAC.LAG], department: "emer", licenceDays: 120, hiredYear: 2023, prefix: "Mrs" },
  { given: "Chiamaka", family: "Eze", gender: "female", role: "pharmacist", title: "Pharmacist", facilities: [FAC.LAG], department: "pharm", licenceDays: 45, hiredYear: 2022, prefix: "Pharm" },
  { given: "Femi", family: "Oladipo", gender: "male", role: "lab-scientist", title: "Medical laboratory scientist", facilities: [FAC.LAG], department: "lab", licenceDays: 270, hiredYear: 2022, prefix: "Mr" },
  { given: "Ikechukwu", family: "Ani", gender: "male", role: "radiographer", title: "Radiographer", facilities: [FAC.LAG], department: "rad", licenceDays: 310, hiredYear: 2023, prefix: "Mr" },
  { given: "Kunle", family: "Shittu", gender: "male", role: "front-desk", title: "Front desk officer", facilities: [FAC.LAG], department: "admin", hiredYear: 2022, prefix: "Mr" },
  { given: "Esther", family: "Udoh", gender: "female", role: "cashier", title: "Cashier", facilities: [FAC.LAG], department: "finance", hiredYear: 2023, prefix: "Miss" },
  { given: "Babatunde", family: "Ilori", gender: "male", role: "store-officer", title: "Store officer", facilities: [FAC.LAG], department: "stores", hiredYear: 2022, prefix: "Mr" },

  // ── Offa clinic ──
  { given: "Abdulwaheed", family: "Raji", gender: "male", role: "doctor", title: "Medical officer in charge", facilities: [FAC.OFA], department: "gopd", licenceDays: 190, hiredYear: 2023, prefix: "Dr" },
  { given: "Kafayat", family: "Oyewole", gender: "female", role: "nurse", title: "Nurse and midwife", facilities: [FAC.OFA], department: "mch", licenceDays: 85, hiredYear: 2023, prefix: "Mrs" },
  { given: "Gbenga", family: "Afolayan", gender: "male", role: "front-desk", title: "Records officer", facilities: [FAC.OFA], department: "admin", hiredYear: 2023, prefix: "Mr" },
  { given: "Habeeb", family: "Yusuf", gender: "male", role: "pharmacist", title: "Pharmacist", facilities: [FAC.OFA], department: "pharm", licenceDays: 260, hiredYear: 2023, prefix: "Pharm" },
  { given: "Rukayat", family: "Adebisi", gender: "female", role: "lab-scientist", title: "Medical laboratory scientist", facilities: [FAC.OFA], department: "lab", licenceDays: -40, hiredYear: 2024, prefix: "Miss" },

  // ── HMO representatives (external, see only their own enrollees) ──
  { given: "Adunni", family: "Coker", gender: "female", role: "hmo-rep", title: "Claims officer, Harmattan Health HMO", facilities: ALL_FACILITIES, payerId: PAYER.HARMATTAN, hiredYear: 2021, prefix: "Mrs" },
  { given: "Victor", family: "Okonkwo", gender: "male", role: "hmo-rep", title: "NHIA desk officer", facilities: ALL_FACILITIES, payerId: PAYER.NHIA, hiredYear: 2020, prefix: "Mr" },
];

/**
 * The group's administrator, who adds staff and gives them roles. Added after
 * the list with fixed details (no random numbers), so every other seeded record
 * stays exactly as it was before this role existed.
 */
function addAdministrator(ctx: SeedContext): void {
  const n = PLANS.length + 1;
  const hireDate = "2022-03-14";
  ctx.db.practitioners.push({
    id: `stf-${pad(n, 3)}`,
    resourceType: "Practitioner",
    ...stamp(FAC.ILR, new Date(`${hireDate}T08:00:00Z`).toISOString()),
    staffNumber: `${ctx.profile.code}-${pad(n, 4)}`,
    name: { prefix: "Mr", given: "Olawale", family: "Akintola" },
    gender: "male",
    phone: "+2348091234567",
    email: `olawale.akintola@${emailDomain(ctx.profile)}`,
    role: "administrator",
    title: "Systems administrator",
    facilityIds: ALL_FACILITIES,
    departmentId: dep(FAC.ILR, "admin"),
    // Anyone who hands out access uses two-factor sign-in
    twoFactorEnabled: true,
    employmentStatus: "active",
    hireDate,
  });
}


/**
 * Front desk officers. The ones in the list above work at the main
 * (outpatient) front desk and post patients to any department. This one sits
 * at the antenatal and gynaecology clinic desk in Ilorin and can only post to
 * obstetrics and gynaecology. Fixed details (no random numbers), so other
 * seeded records stay the same.
 */
function addDepartmentalDesk(ctx: SeedContext): void {
  for (const p of ctx.db.practitioners) if (p.role === "front-desk") p.deskType = "outpatient";
  const n = ctx.db.practitioners.length + 1;
  const hireDate = "2023-06-05";
  ctx.db.practitioners.push({
    id: `stf-${pad(n, 3)}`,
    resourceType: "Practitioner",
    ...stamp(FAC.ILR, new Date(`${hireDate}T08:00:00Z`).toISOString()),
    staffNumber: `${ctx.profile.code}-${pad(n, 4)}`,
    name: { prefix: "Mrs", given: "Hafsat", family: "Olaniyan" },
    gender: "female",
    phone: "+2348067452310",
    email: `hafsat.olaniyan@${emailDomain(ctx.profile)}`,
    role: "front-desk",
    title: "Clinic clerk, antenatal and gynaecology clinic",
    facilityIds: [FAC.ILR],
    departmentId: dep(FAC.ILR, "obg"),
    deskType: "departmental",
    twoFactorEnabled: false,
    employmentStatus: "active",
    hireDate,
    // A second front desk sign-in on the role picker, next to the outpatient desk
    demoVariant: true,
  });
}

/**
 * Doctors in training at Ilorin, so theatre teams and supervision have
 * someone to show. Fixed details (no random numbers), so other seeded
 * records stay the same.
 * - A resident in obstetrics and gynaecology, supervised by the consultant
 *   obstetrician (the specialist demo sign-in), and a role-picker sign-in herself.
 * - An intern (house officer) in surgery, supervised by the consultant surgeon.
 * Every other doctor is an attending.
 */
function addDoctorsInTraining(ctx: SeedContext): void {
  const people = [
    { prefix: "Dr", given: "Ifeoluwa", family: "Adewale", gender: "female" as const, title: "Resident doctor (senior registrar), obstetrics and gynaecology", department: "obg", supervisor: "Folasade Ogunbiyi", demo: true, phone: "+2348034417821", licence: "MDCN/R/48213", hireDate: "2023-01-09", licenceDays: 210 },
    { prefix: "Dr", given: "Nasiru", family: "Abubakar", gender: "male" as const, title: "House officer (intern), surgery", department: "surg", supervisor: "Yusuf Lawal", demo: false, phone: "+2349052238146", licence: "MDCN/R/61507", hireDate: "2026-03-02", licenceDays: 300 },
  ];
  const byName = (full: string) => ctx.db.practitioners.find((p) => `${p.name.given} ${p.name.family}` === full);
  // Everyone already seeded as a doctor is an attending
  for (const p of ctx.db.practitioners) if (p.role === "doctor") p.grade = "attending";
  for (const person of people) {
    const n = ctx.db.practitioners.length + 1;
    ctx.db.practitioners.push({
      id: `stf-${pad(n, 3)}`,
      resourceType: "Practitioner",
      ...stamp(FAC.ILR, new Date(`${person.hireDate}T08:00:00Z`).toISOString()),
      staffNumber: `${ctx.profile.code}-${pad(n, 4)}`,
      name: { prefix: person.prefix, given: person.given, family: person.family },
      gender: person.gender,
      phone: person.phone,
      email: `${person.given}.${person.family}@${emailDomain(ctx.profile)}`.toLowerCase(),
      role: "doctor",
      title: person.title,
      facilityIds: [FAC.ILR],
      departmentId: dep(FAC.ILR, person.department),
      grade: "resident",
      supervisorId: byName(person.supervisor)?.id,
      // The resident is a second doctor sign-in on the role picker
      ...(person.demo ? { demoVariant: true } : {}),
      licence: { number: person.licence, regulator: "MDCN", issuedDate: dateFromNow(ctx, person.licenceDays - 365), expiryDate: dateFromNow(ctx, person.licenceDays) },
      twoFactorEnabled: true,
      employmentStatus: "active",
      hireDate: person.hireDate,
    });
  }
}

/**
 * The quality control officer: makes sure patients get good, safe care across
 * the group, so works at all three facilities. Fixed details (no random numbers).
 */
function addQualityOfficer(ctx: SeedContext): void {
  const n = ctx.db.practitioners.length + 1;
  const hireDate = "2021-09-13";
  ctx.db.practitioners.push({
    id: `stf-${pad(n, 3)}`,
    resourceType: "Practitioner",
    ...stamp(FAC.ILR, new Date(`${hireDate}T08:00:00Z`).toISOString()),
    staffNumber: `${ctx.profile.code}-${pad(n, 4)}`,
    name: { prefix: "Mrs", given: "Yetunde", family: "Balogun" },
    gender: "female",
    phone: "+2348023361945",
    email: `yetunde.balogun@${emailDomain(ctx.profile)}`,
    role: "quality-officer",
    title: "Quality and patient safety officer",
    facilityIds: ALL_FACILITIES,
    departmentId: dep(FAC.ILR, "admin"),
    twoFactorEnabled: true,
    employmentStatus: "active",
    hireDate,
  });
}

/**
 * Seniority and heads of department. Fixed choices (no random numbers), so
 * other seeded records do not move. Heads of department get the "head" level.
 */
const LEVELS: Record<string, "senior" | "head"> = {
  "Bukola Afolabi": "head", // Matron (chief nursing officer)
  "Blessing Etim": "senior",
  "Aisha Abdullahi": "senior",
  "Ibrahim Salihu": "head",
  "Segun Akinola": "head",
  "Patience Okon": "head",
};

/** [facility, department code, "Given Family"] */
const HEADS: [ID, string, string][] = [
  [FAC.ILR, "nursing", "Bukola Afolabi"],
  [FAC.ILR, "med", "Chinedu Okafor"],
  [FAC.ILR, "surg", "Yusuf Lawal"],
  [FAC.ILR, "obg", "Folasade Ogunbiyi"],
  [FAC.ILR, "theatre", "Olumide Bankole"],
  [FAC.ILR, "pharm", "Ibrahim Salihu"],
  [FAC.ILR, "lab", "Segun Akinola"],
  [FAC.ILR, "rad", "Ngozi Nwachukwu"],
  [FAC.ILR, "admin", "Tunde Adeyemi"],
  [FAC.ILR, "hr", "Funmilayo Adebayo"],
  [FAC.LAG, "med", "Chinedu Okafor"],
  [FAC.LAG, "paed", "Zainab Mohammed"],
  [FAC.LAG, "admin", "Adaeze Nwosu"],
  [FAC.OFA, "gopd", "Abdulwaheed Raji"],
];

function assignLevelsAndHeads(ctx: SeedContext): void {
  const byName = (full: string) => ctx.db.practitioners.find((p) => `${p.name.given} ${p.name.family}` === full)!;
  for (const [full, level] of Object.entries(LEVELS)) byName(full).accessLevel = level;
  for (const [facilityId, code, full] of HEADS) {
    const department = ctx.db.departments.find((d) => d.id === dep(facilityId, code));
    const head = byName(full);
    if (!department) continue;
    department.headId = head.id;
    // Roles with a "head" level get it while they head a department
    if (LEVEL_EXTRAS[head.role]?.head) head.accessLevel = "head";
  }
}

export function seedStaff(ctx: SeedContext): void {
  PLANS.forEach((plan, index) => {
    const n = index + 1;
    const regulator = REGULATOR_BY_ROLE[plan.role];
    const hireDate = `${plan.hiredYear}-${pad(ctx.rng.int(1, 12), 2)}-${pad(ctx.rng.int(1, 28), 2)}`;
    const homeFacility = plan.facilities[0];
    const practitioner: Practitioner = {
      id: `stf-${pad(n, 3)}`,
      resourceType: "Practitioner",
      ...stamp(homeFacility, new Date(`${hireDate}T08:00:00Z`).toISOString()),
      staffNumber: plan.role === "hmo-rep" ? `EXT-${pad(n, 3)}` : `${ctx.profile.code}-${pad(n, 4)}`,
      name: { prefix: plan.prefix, given: plan.given, family: plan.family },
      gender: plan.gender,
      phone: nigerianPhone(ctx.rng),
      // HMO staff work for the HMO, so they get a different (made-up) domain
      email: `${plan.given}.${plan.family}`.toLowerCase().replace(/[^a-z.]/g, "") + "@" + (plan.role === "hmo-rep" ? "hmo-partner.example" : emailDomain(ctx.profile)),
      role: plan.role,
      title: plan.title,
      specialty: plan.specialty,
      facilityIds: plan.facilities,
      departmentId: plan.department ? dep(homeFacility, plan.department) : undefined,
      twoFactorEnabled: requiresTwoFactor(plan.role) || plan.role === "group-super-admin",
      payerId: plan.payerId,
      employmentStatus: plan.onLeave ? "on-leave" : "active",
      hireDate,
    };
    if (regulator && plan.licenceDays !== undefined) {
      const expiryDate = dateFromNow(ctx, plan.licenceDays);
      practitioner.licence = {
        number: LICENCE_FORMAT[regulator](ctx.rng.int(1000, 99999)),
        regulator,
        // Nigerian practising licences are renewed yearly
        issuedDate: dateFromNow(ctx, plan.licenceDays - 365),
        expiryDate,
      };
    }
    ctx.db.practitioners.push(practitioner);
  });
  addAdministrator(ctx);
  addDepartmentalDesk(ctx);
  addDoctorsInTraining(ctx);
  addQualityOfficer(ctx);
  addAmbulanceStaff(ctx);
  addMortuaryStaff(ctx);
  addMedicalDirectors(ctx);
  // One sign-in account per role for the role picker, preferring the main hospital.
  // Marked here so later role changes by an admin cannot swap the demo accounts.
  const byRole = new Map<string, Practitioner>();
  for (const p of ctx.db.practitioners) {
    if (p.employmentStatus !== "active") continue;
    const current = byRole.get(p.role);
    if (!current || (!current.facilityIds.includes(FAC.ILR) && p.facilityIds.includes(FAC.ILR))) byRole.set(p.role, p);
  }
  for (const p of byRole.values()) p.demoAccount = true;
  assignLevelsAndHeads(ctx);
  // A second nurse sign-in at the ordinary level, to compare with the Matron
  const staffNurse = ctx.db.practitioners.find((p) => p.name.given === "Grace" && p.name.family === "Eze")!;
  staffNurse.demoVariant = true;
}
