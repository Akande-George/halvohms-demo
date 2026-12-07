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
import type { Regulator, RoleId } from "@/lib/types";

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
    dashboard: V,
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
  },

  specialist: {
    dashboard: V,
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
  },

  nurse: {
    dashboard: V,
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
  },

  pharmacist: {
    ...CLINICAL_READ,
    dashboard: V,
    prescriptions: ["view", "update"],
    dispensing: VCU,
    "pharmacy-stock": VCU,
    inventory: VC,
    procurement: VC,
    roster: V,
    leave: VC,
  },

  "lab-scientist": {
    dashboard: V,
    patients: V,
    encounters: V,
    "lab-orders": ["view", "update"],
    "lab-results": VCUA,
    inventory: VC,
    roster: V,
    leave: VC,
  },

  radiographer: {
    dashboard: V,
    patients: V,
    encounters: V,
    imaging: VCUA,
    roster: V,
    leave: VC,
  },

  "front-desk": {
    dashboard: V,
    patients: VCU,
    consent: VCU,
    appointments: VCU,
    queue: VCU,
    insurance: V,
    billing: V,
    leave: VC,
  },

  cashier: {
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
  },

  // Adds staff and gives them a role and facilities. Sees no patient or money data (minimum access).
  administrator: {
    dashboard: V,
    users: VCU,
    hr: V,
    leave: VC,
  },

  "hr-officer": {
    dashboard: V,
    hr: ALL,
    leave: VCUA,
    roster: VCUA,
    // HR can add staff and assign roles too
    users: VCU,
    reports: ["view", "export"],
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
    dashboard: V,
    inventory: VCUA,
    procurement: VCUA,
    "pharmacy-stock": V,
    leave: VC,
  },

  "theatre-coordinator": {
    dashboard: V,
    patients: V,
    encounters: V,
    theatre: VCUA,
    inpatient: V,
    inventory: VC,
    roster: V,
    leave: VC,
  },

  // Task view only
  cleaner: { tasks: ["view", "update"] },
  porter: { tasks: ["view", "update"] },
};

/** Can this role do this action on this resource? */
export function can(role: RoleId, resource: Resource, action: Action = "view"): boolean {
  return PERMISSIONS[role][resource]?.includes(action) ?? false;
}

/** Every resource the role can at least view. Handy for building the sidebar. */
export function visibleResources(role: RoleId): Resource[] {
  return RESOURCES.filter((resource) => can(role, resource, "view"));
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
