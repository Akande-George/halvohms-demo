/**
 * Role-based access control.
 *
 * Each role gets a map of resource → allowed actions. Pages use `can()` to
 * hide menu items and block screens; the data layer uses it again before
 * every write, so a hidden button is never the only protection.
 *
 * Facility scope is a separate check (see lib/data/access.ts): a nurse may
 * "view patients", but only in the facilities she is assigned to.
 */
import type { AccessLevel, Regulator, RoleId } from "@/lib/types";

export const RESOURCES = [
  "dashboard",
  "patients",
  "consent",
  "appointments",
  "queue",
  "encounters",
  "vitals",
  "clinical-notes",
  "diagnoses",
  "lab-orders",
  "lab-results",
  "imaging",
  "prescriptions",
  "dispensing",
  "pharmacy-stock",
  "inpatient",
  "nursing-notes",
  "medication-administration",
  "theatre",
  "maternity",
  "immunisations",
  "billing",
  "payments",
  "price-list",
  "insurance",
  "preauth",
  "claims",
  "claim-review",
  "inventory",
  "procurement",
  "hr",
  "leave",
  "roster",
  "facilities",
  "users",
  "reports",
  "audit-log",
  "tasks",
  // Cafeteria menu and till. view = see the menu; create = sell; update = add dishes, mark sold out; approve = change prices, void a sale
  "cafeteria",
  // Inpatient diets and ward meal rounds. create = order a diet; update = mark a meal round sent
  "diet",
  // Attendings co-sign residents' discharge summaries and resident-led operations. approve = co-sign
  "cosign",
  // Ambulance calls and trips. create = log a call and dispatch; update = move a trip on;
  // approve = hand the patient over to the emergency department
  "ambulance",
  // The crew's care record on the way. create = vitals and first aid; approve = give medicines (paramedics)
  "prehospital-care",
  // Death certificates (WHO cause of death). create = certify a death (doctors)
  "death-records",
  // The mortuary. create = admit a body; update = police clearance, embalming; approve = release to the family
  "mortuary",
  // Quality dashboard and the incident and feedback log. create = log a case; update = assign, add notes, close
  "quality",
  // Blood bank. create = receive a unit; update = screen, crossmatch, discard; approve = issue to a patient
  "blood-bank",
  // Staff chat and notices. Posting a notice is decided by announceTargets(), not by this map
  "messages",
  "announcements",
] as const;

export type Resource = (typeof RESOURCES)[number];

/** approve covers sign-offs: authorise a lab result, approve leave, review a claim. */
export type Action = "view" | "create" | "update" | "approve" | "export";

type PermissionMap = Partial<Record<Resource, readonly Action[]>>;

// Short names for common action sets
const V = ["view"] as const;
const VC = ["view", "create"] as const;
const VCU = ["view", "create", "update"] as const;
const VCUA = ["view", "create", "update", "approve"] as const;
const ALL = ["view", "create", "update", "approve", "export"] as const;

/** Everything except the HMO review screen, which belongs to HMO reps. */
function everything(): PermissionMap {
  const map: PermissionMap = {};
  for (const resource of RESOURCES) map[resource] = ALL;
  delete map["claim-review"];
  // Co-signing is for supervising doctors, not administrators
  delete map.cosign;
  // Only doctors and nurses take vital signs; administrators can read them
  map.vitals = V;
  return map;
}

const CLINICAL_READ: PermissionMap = {
  patients: V,
  encounters: V,
  vitals: V,
  diagnoses: V,
  "lab-results": V,
  prescriptions: V,
};

export const PERMISSIONS: Record<RoleId, PermissionMap> = {
  "group-super-admin": everything(),

  "facility-admin": {
    ...everything(),
    // Only group admins create facilities; facility admins can edit their own
    facilities: ["view", "update"],
  },

  doctor: {
    "blood-bank": V,
    messages: VC,
    announcements: V,
    dashboard: V,
    // Only a resident's own supervisor can sign; the page lists just their items
    cosign: ["view", "approve"],
    // Doctors certify deaths
    "death-records": VC,
    patients: VCU,
    consent: VC,
    appointments: VCU,
    queue: VCU,
    encounters: VCU,
    vitals: VCU,
    "clinical-notes": VCU,
    diagnoses: VCU,
    "lab-orders": VC,
    "lab-results": V,
    imaging: VC,
    prescriptions: VCU,
    inpatient: VCU,
    "nursing-notes": V,
    "medication-administration": V,
    theatre: VC,
    maternity: VCU,
    immunisations: VCU,
    preauth: VC,
    insurance: V,
    roster: V,
    leave: VC,
    cafeteria: V,
    // Order an inpatient's hospital diet
    diet: VC,
  },

  specialist: {
    "blood-bank": V,
    messages: VC,
    announcements: V,
    dashboard: V,
    cosign: ["view", "approve"],
    // Doctors certify deaths
    "death-records": VC,
    patients: VCU,
    consent: VC,
    appointments: VCU,
    queue: VCU,
    encounters: VCU,
    vitals: VCU,
    "clinical-notes": VCU,
    diagnoses: VCU,
    "lab-orders": VC,
    "lab-results": V,
    imaging: VC,
    prescriptions: VCU,
    inpatient: VCU,
    "nursing-notes": V,
    "medication-administration": V,
    theatre: VCU,
    maternity: VCU,
    immunisations: VCU,
    preauth: VC,
    insurance: V,
    roster: V,
    leave: VC,
    cafeteria: V,
    // Order an inpatient's hospital diet
    diet: VC,
  },

  nurse: {
    "blood-bank": V,
    messages: VC,
    announcements: V,
    dashboard: V,
    "death-records": V,
    patients: ["view", "update"],
    consent: VC,
    appointments: V,
    queue: VCU,
    encounters: ["view", "update"],
    vitals: VCU,
    "clinical-notes": V,
    diagnoses: V,
    "lab-orders": V,
    "lab-results": V,
    prescriptions: V,
    inpatient: VCU,
    "nursing-notes": VCU,
    "medication-administration": VCU,
    theatre: V,
    // Nurses include midwives, who run antenatal clinic, the labour ward and immunisation
    maternity: VCU,
    immunisations: VCU,
    // Wards ask the store for supplies
    inventory: VC,
    roster: V,
    leave: VC,
    cafeteria: V,
    // Order an inpatient's hospital diet
    diet: VC,
  },

  pharmacist: {
    messages: VC,
    announcements: V,
    ...CLINICAL_READ,
    dashboard: V,
    prescriptions: ["view", "update"],
    dispensing: VCU,
    "pharmacy-stock": VCU,
    inventory: VC,
    procurement: VC,
    roster: V,
    leave: VC,
    cafeteria: V,
  },

  "lab-scientist": {
    "blood-bank": VCUA,
    messages: VC,
    announcements: V,
    dashboard: V,
    patients: V,
    encounters: V,
    "lab-orders": ["view", "update"],
    "lab-results": VCUA,
    inventory: VC,
    roster: V,
    leave: VC,
    cafeteria: V,
  },

  radiographer: {
    messages: VC,
    announcements: V,
    dashboard: V,
    patients: V,
    encounters: V,
    imaging: VCUA,
    roster: V,
    leave: VC,
    cafeteria: V,
  },

  "front-desk": {
    messages: VC,
    announcements: V,
    dashboard: V,
    // Records officers give certified copies of death certificates to families
    "death-records": V,
    patients: VCU,
    consent: VCU,
    appointments: VCU,
    queue: VCU,
    insurance: V,
    billing: V,
    leave: VC,
    cafeteria: V,
  },

  cashier: {
    messages: VC,
    announcements: V,
    dashboard: V,
    patients: V,
    billing: VCU,
    payments: VC,
    "price-list": V,
    insurance: V,
    // The cashier also runs the HMO desk: requests pre-authorisations and prepares claims
    preauth: VC,
    claims: VCU,
    leave: VC,
    cafeteria: V,
  },

  // Adds staff and gives them a role and facilities. Sees no patient or money data (minimum access).
  administrator: {
    messages: VC,
    announcements: V,
    dashboard: V,
    users: VCU,
    hr: V,
    leave: VC,
    cafeteria: V,
  },

  "hr-officer": {
    messages: VC,
    announcements: V,
    dashboard: V,
    hr: ALL,
    leave: VCUA,
    roster: VCUA,
    // HR can add staff and assign roles too
    users: VCU,
    reports: ["view", "export"],
    cafeteria: V,
  },

  // HMO reps only ever see their own payer's enrollees (enforced in the data layer)
  "hmo-rep": {
    dashboard: V,
    patients: V,
    insurance: V,
    preauth: ["view", "approve"],
    claims: V,
    "claim-review": ["view", "approve"],
    reports: ["view", "export"],
  },

  "store-officer": {
    messages: VC,
    announcements: V,
    dashboard: V,
    inventory: VCUA,
    procurement: VCUA,
    "pharmacy-stock": V,
    leave: VC,
    cafeteria: V,
  },

  "theatre-coordinator": {
    "blood-bank": V,
    messages: VC,
    announcements: V,
    dashboard: V,
    patients: V,
    encounters: V,
    theatre: VCUA,
    inpatient: V,
    inventory: VC,
    roster: V,
    leave: VC,
    cafeteria: V,
  },

  // Runs the cafeteria till and the kitchen's ward meal rounds. Sees ward lists with diets and allergies only.
  "catering-officer": {
    messages: VC,
    announcements: V,
    dashboard: V,
    cafeteria: VCU,
    diet: ["view", "update"],
    roster: V,
    leave: VC,
  },

  // Makes sure patients get good, safe care: watches the quality dashboard and
  // runs the incident and feedback log. Sees patient names and identity only,
  // never clinical notes, results or prescriptions (minimum access).
  "quality-officer": {
    messages: VC,
    announcements: V,
    dashboard: V,
    quality: VCU,
    patients: V,
    leave: VC,
  },

  // Ambulance service. The dispatcher takes calls, sends ambulances and runs the fleet board
  dispatcher: {
    messages: VC,
    announcements: V,
    dashboard: V,
    ambulance: VCU,
    patients: V,
    roster: V,
    leave: VC,
  },
  // Senior paramedic: leads the crew, records care including medicines, hands over to the emergency department
  paramedic: {
    messages: VC,
    announcements: V,
    dashboard: V,
    ambulance: ["view", "update", "approve"],
    "prehospital-care": ["view", "create", "approve"],
    patients: V,
    roster: V,
    leave: VC,
  },
  // Emergency medical technician: vitals and first aid, no medicines. Can hand over (BLS crews have no paramedic)
  emt: {
    messages: VC,
    announcements: V,
    dashboard: V,
    ambulance: ["view", "update", "approve"],
    "prehospital-care": VC,
    patients: V,
    roster: V,
    leave: VC,
  },
  // Drives and updates the trip status only; no patient records
  "ambulance-driver": {
    messages: VC,
    announcements: V,
    dashboard: V,
    ambulance: ["view", "update"],
    roster: V,
    leave: VC,
  },

  // Receives bodies into the mortuary, keeps the register and releases bodies to families
  "mortuary-attendant": {
    messages: VC,
    announcements: V,
    dashboard: V,
    mortuary: ["view", "create", "update", "approve"],
    "death-records": V,
    patients: V,
    roster: V,
    leave: VC,
  },

  // Task view only
  cleaner: { tasks: ["view", "update"] },
  porter: { tasks: ["view", "update"] },
};

// ─── Access levels within a role ────────────────────────────────────────

/** Someone signed in: their role, and how senior they are within it. */
export type Who = RoleId | { role: RoleId; accessLevel?: AccessLevel; medicalDirectorOf?: string };

/** What "senior" and "head" mean for each role, and what they add. */
export interface LevelInfo {
  label: string;
  /** Plain-English list of what this level adds on top of the role */
  adds: string[];
  extra: PermissionMap;
}

// Heads run their team: rota, leave and the team's staff records (team only, see lib/data/teams.ts)
const RUNS_TEAM: PermissionMap = { roster: VCUA, leave: VCUA, hr: V };
const RUNS_TEAM_ADDS = ["Draw up and approve the team rota and swaps", "Approve or reject leave for their team", "See the team's staff records and attendance"];
// Approve supply requests from their own department only; issuing, counting and transfers stay with the store
const APPROVES_SUPPLIES: PermissionMap = { inventory: ["view", "create", "approve"] };

/**
 * The Medical Director: one doctor per facility, on top of their own level.
 * Runs the doctors' leave and rota, sees the quality measures and incident log
 * (read only), and countersigns every death certificate at the facility.
 */
export const MEDICAL_DIRECTOR: LevelInfo = {
  label: "Medical Director",
  adds: ["Approve doctors' leave, rota and swaps", "See quality measures and incidents", "Countersign death certificates"],
  extra: { ...RUNS_TEAM, quality: V, "death-records": ["view", "create", "approve"] },
};

/** Is this person the Medical Director of a facility? */
export function isMedicalDirector(who: Who): boolean {
  return typeof who !== "string" && !!who.medicalDirectorOf && (who.role === "doctor" || who.role === "specialist");
}

/** "Medical Director", "Medical officer", or nothing for other roles (consultants keep their title). */
export function doctorPostLabel(who: { role: RoleId; medicalDirectorOf?: string }): string | undefined {
  if (isMedicalDirector(who)) return "Medical Director";
  return who.role === "doctor" ? "Medical officer" : undefined;
}

export const LEVEL_EXTRAS: Partial<Record<RoleId, Partial<Record<Exclude<AccessLevel, "staff">, LevelInfo>>>> = {
  nurse: {
    senior: { label: "Senior nurse (nurse in charge)", adds: ["Draw up the ward rota", "Approve ward supply requests"], extra: { roster: VCU, ...APPROVES_SUPPLIES } },
    head: { label: "Matron (chief nurse)", adds: [...RUNS_TEAM_ADDS, "Approve ward supply requests"], extra: { ...RUNS_TEAM, ...APPROVES_SUPPLIES } },
  },
  doctor: {
    senior: { label: "Senior registrar", adds: ["Book theatre cases", "Request HMO pre-authorisation"], extra: { theatre: VCU, preauth: VCU } },
    head: { label: "Head of department / consultant in charge", adds: [...RUNS_TEAM_ADDS, "Book theatre cases"], extra: { ...RUNS_TEAM, theatre: VCU, preauth: VCU } },
  },
  specialist: {
    senior: { label: "Senior consultant", adds: ["Request HMO pre-authorisation"], extra: { preauth: VCU } },
    head: { label: "Head of department", adds: RUNS_TEAM_ADDS, extra: { ...RUNS_TEAM, preauth: VCU } },
  },
  pharmacist: {
    senior: { label: "Senior pharmacist", adds: ["Raise purchase orders for the pharmacy"], extra: { procurement: VCU } },
    head: { label: "Chief pharmacist", adds: [...RUNS_TEAM_ADDS, "Raise and update pharmacy purchase orders"], extra: { ...RUNS_TEAM, procurement: VCU } },
  },
  "lab-scientist": {
    senior: { label: "Senior lab scientist", adds: ["Change lab orders"], extra: { "lab-orders": VCU } },
    head: { label: "Chief medical lab scientist", adds: [...RUNS_TEAM_ADDS, "Approve lab supply requests"], extra: { ...RUNS_TEAM, "lab-orders": VCU, ...APPROVES_SUPPLIES } },
  },
  radiographer: {
    head: { label: "Head of radiology", adds: RUNS_TEAM_ADDS, extra: RUNS_TEAM },
  },
  "front-desk": {
    senior: { label: "Senior records officer", adds: ["Approve booking changes for the desk"], extra: { appointments: VCUA } },
    head: { label: "Head of health records", adds: RUNS_TEAM_ADDS, extra: { ...RUNS_TEAM, appointments: VCUA } },
  },
  cashier: {
    senior: { label: "Senior cashier", adds: ["See the price list"], extra: { "price-list": V } },
    head: { label: "Head of revenue", adds: [...RUNS_TEAM_ADDS, "Change prices on the price list"], extra: { ...RUNS_TEAM, "price-list": VCU } },
  },
  "store-officer": {
    head: { label: "Head of stores", adds: RUNS_TEAM_ADDS, extra: RUNS_TEAM },
  },
  "theatre-coordinator": {
    head: { label: "Theatre manager", adds: RUNS_TEAM_ADDS, extra: RUNS_TEAM },
  },
  "catering-officer": {
    head: {
      label: "Catering manager",
      adds: ["Change menu prices", "Void a cafeteria sale (with a reason)", ...RUNS_TEAM_ADDS],
      extra: { ...RUNS_TEAM, cafeteria: ["view", "create", "update", "approve"] },
    },
  },
};

/** The levels a role can have, starting with "staff". Admin roles have only one. */
export function levelsFor(role: RoleId): AccessLevel[] {
  const extras = LEVEL_EXTRAS[role];
  return ["staff", ...(["senior", "head"] as const).filter((l) => extras?.[l])];
}

/** "Matron (chief nurse)", or the plain role name for the staff level. */
export function levelLabel(role: RoleId, level: AccessLevel = "staff"): string {
  return level === "staff" ? ROLE_LABELS[role] : (LEVEL_EXTRAS[role]?.[level]?.label ?? ROLE_LABELS[role]);
}

/**
 * The label for a person: "Medical Director" or "Medical officer" for doctors,
 * "Resident doctor" for doctors in training, otherwise their level label
 * ("Matron (chief nurse)", or the role name).
 */
export function personLabel(p: { role: RoleId; accessLevel?: AccessLevel; grade?: string; medicalDirectorOf?: string }): string {
  if (isMedicalDirector(p)) return "Medical Director";
  if (p.role === "doctor" && p.grade === "resident") return "Resident doctor";
  if (p.role === "doctor" && (p.accessLevel ?? "staff") === "staff") return "Medical officer";
  return levelLabel(p.role, p.accessLevel);
}

/** Extra permissions for this level; a head also gets everything a senior gets. */
function extrasFor(role: RoleId, level: AccessLevel = "staff"): PermissionMap[] {
  const extras = LEVEL_EXTRAS[role];
  if (!extras || level === "staff") return [];
  return level === "head" ? [extras.senior?.extra ?? {}, extras.head?.extra ?? {}] : [extras.senior?.extra ?? {}];
}

/** Can this person (or plain role) do this action on this resource? */
export function can(who: Who, resource: Resource, action: Action = "view"): boolean {
  const role = typeof who === "string" ? who : who.role;
  if (PERMISSIONS[role][resource]?.includes(action)) return true;
  if (typeof who === "string") return false;
  if (isMedicalDirector(who) && MEDICAL_DIRECTOR.extra[resource]?.includes(action)) return true;
  return extrasFor(role, who.accessLevel).some((map) => map[resource]?.includes(action));
}

/** True if the role alone (not a senior or head level) allows it. Used for whole-facility powers. */
export function roleCan(role: RoleId, resource: Resource, action: Action = "view"): boolean {
  return PERMISSIONS[role][resource]?.includes(action) ?? false;
}

/** Every resource the role can at least view. Handy for building the sidebar. */
export function visibleResources(who: Who): Resource[] {
  return RESOURCES.filter((resource) => can(who, resource, "view"));
}

export const ROLE_LABELS: Record<RoleId, string> = {
  "group-super-admin": "Group super admin",
  "facility-admin": "Facility admin",
  administrator: "Administrator",
  doctor: "Doctor",
  specialist: "Specialist",
  nurse: "Nurse",
  pharmacist: "Pharmacist",
  "lab-scientist": "Lab scientist",
  radiographer: "Radiographer",
  "front-desk": "Front desk and records",
  cashier: "Cashier",
  "hr-officer": "HR officer",
  "hmo-rep": "HMO representative",
  "store-officer": "Store officer",
  "theatre-coordinator": "Theatre coordinator",
  "catering-officer": "Catering officer",
  "quality-officer": "Quality control officer",
  dispatcher: "Ambulance dispatcher",
  paramedic: "Paramedic",
  emt: "Emergency medical technician",
  "ambulance-driver": "Ambulance driver",
  "mortuary-attendant": "Mortuary attendant",
  cleaner: "Cleaner",
  porter: "Porter",
};

/** Roles that see clinical records and must use two-factor sign-in. */
export const CLINICAL_ROLES: RoleId[] = [
  "doctor",
  "specialist",
  "nurse",
  "pharmacist",
  "lab-scientist",
  "radiographer",
  "theatre-coordinator",
];

/** The body that licenses each clinical role in Nigeria. */
export const REGULATOR_BY_ROLE: Partial<Record<RoleId, Regulator>> = {
  doctor: "MDCN",
  specialist: "MDCN",
  nurse: "NMCN",
  "theatre-coordinator": "NMCN",
  pharmacist: "PCN",
  "lab-scientist": "MLSCN",
  radiographer: "RRBN",
};

/** Full names of the regulators, for screens. */
export const REGULATOR_NAME: Record<Regulator, string> = {
  MDCN: "Medical and Dental Council of Nigeria",
  NMCN: "Nursing and Midwifery Council of Nigeria",
  PCN: "Pharmacy Council of Nigeria",
  MLSCN: "Medical Laboratory Science Council of Nigeria",
  RRBN: "Radiographers Registration Board of Nigeria",
};

export function requiresTwoFactor(role: RoleId): boolean {
  return CLINICAL_ROLES.includes(role);
}

/**
 * Roles that give other people access. Each can only hand out roles below
 * it, so nobody can promote themselves or a friend above their own level:
 *   group super admin → anything
 *   facility admin    → anything except group super admin and facility admin
 *   administrator, HR → anything except the four access-managing roles
 */
export const ACCESS_ROLES: RoleId[] = ["group-super-admin", "facility-admin", "administrator", "hr-officer"];

export function canGrantRole(granter: RoleId, role: RoleId): boolean {
  if (role === "hmo-rep") return false; // HMO reps are set up with their HMO
  if (granter === "group-super-admin") return true;
  if (granter === "facility-admin") return role !== "group-super-admin" && role !== "facility-admin";
  if (granter === "administrator" || granter === "hr-officer") return !ACCESS_ROLES.includes(role);
  return false;
}

/** Clinicians and anyone who manages access must use two-factor sign-in. */
export function needsTwoFactor(role: RoleId): boolean {
  return requiresTwoFactor(role) || ACCESS_ROLES.includes(role);
}

/** Only the group super admin can pick "All facilities" in the switcher. */
export function canViewAllFacilities(role: RoleId): boolean {
  return role === "group-super-admin";
}

/** Cleaners and porters get a simple task list instead of the full app. */
export function isTaskViewOnly(role: RoleId): boolean {
  return role === "cleaner" || role === "porter";
}

/** Roles that may use break-glass emergency access to a patient outside their scope. */
export function canBreakGlass(role: RoleId): boolean {
  return role === "doctor" || role === "specialist" || role === "nurse";
}
