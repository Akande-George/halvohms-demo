/**
 * The "Quick actions" card on each role's dashboard: the two to four things
 * that role does most. Links to modules from later phases are marked
 * `ready: false` and shown as "Soon" until those pages exist.
 */
import type { LucideIcon } from "lucide-react";
import {
  Banknote,
  BedDouble,
  Building2,
  ClipboardList,
  ClipboardPen,
  Soup,
  UtensilsCrossed,
  CalendarPlus,
  ClipboardCheck,
  FilePlus2,
  FlaskConical,
  HeartPulse,
  PackagePlus,
  Pill,
  ScanLine,
  Scissors,
  ScrollText,
  Search,
  ShieldCheck,
  UserPlus,
  CalendarRange,
  FileClock,
  IdCard,
  UserCog,
  Siren,
} from "lucide-react";
import type { AccessLevel, RoleId } from "@/lib/types";

export interface QuickAction {
  label: string;
  description: string;
  href: string;
  icon: LucideIcon;
  tone: "brand" | "ok" | "warn" | "danger" | "info" | "violet";
  ready: boolean;
}

const A = {
  register: { label: "Register patient", description: "With the duplicate check", href: "/patients/new", icon: UserPlus, tone: "brand", ready: true },
  findPatient: { label: "Find a patient", description: "Search across the group", href: "/patients", icon: Search, tone: "info", ready: true },
  book: { label: "Book appointment", description: "Or check someone in", href: "/appointments", icon: CalendarPlus, tone: "violet", ready: true },
  nextPatient: { label: "See next patient", description: "From today's queue", href: "/queue", icon: HeartPulse, tone: "brand", ready: true },
  triage: { label: "Triage", description: "Record vitals", href: "/queue", icon: ClipboardCheck, tone: "ok", ready: true },
  labQueue: { label: "Lab work list", description: "Collect, enter and sign off", href: "/lab", icon: FlaskConical, tone: "info", ready: true },
  imagingQueue: { label: "Imaging work list", description: "Report studies", href: "/imaging", icon: ScanLine, tone: "violet", ready: true },
  dispense: { label: "Dispense", description: "Prescriptions waiting", href: "/pharmacy", icon: Pill, tone: "ok", ready: true },
  wards: { label: "Wards and beds", description: "Admit, transfer, discharge", href: "/wards", icon: BedDouble, tone: "violet", ready: true },
  wardRound: { label: "Ward round", description: "Bed by bed: NEWS2, results, plan", href: "/wards/round", icon: ClipboardPen, tone: "brand", ready: true },
  theatre: { label: "Theatre list", description: "Checklists and team", href: "/theatre", icon: Scissors, tone: "danger", ready: true },
  payment: { label: "Take a payment", description: "Full or part payment", href: "/billing", icon: Banknote, tone: "ok", ready: true },
  claim: { label: "Prepare a claim", description: "For an HMO or NHIA", href: "/insurance", icon: FilePlus2, tone: "info", ready: true },
  reviewClaims: { label: "Review claims", description: "Approve, query or reject", href: "/insurance", icon: ShieldCheck, tone: "brand", ready: true },
  preAuth: { label: "Pre-authorisations", description: "Decide on requests", href: "/insurance?tab=preauth", icon: FileClock, tone: "warn", ready: true },
  stock: { label: "Receive goods", description: "Or raise a purchase order", href: "/inventory?tab=orders", icon: PackagePlus, tone: "warn", ready: true },
  storeRequests: { label: "Ward requests", description: "Approve and issue requisitions", href: "/inventory?tab=requisitions", icon: ClipboardList, tone: "brand", ready: true },
  askStore: { label: "Ask the store", description: "Raise a requisition", href: "/inventory?tab=requisitions", icon: ClipboardList, tone: "info", ready: true },
  leave: { label: "Leave requests", description: "Approve or decline", href: "/hr?tab=leave", icon: FileClock, tone: "warn", ready: true },
  licences: { label: "Licences", description: "Expired and expiring", href: "/hr?tab=licences", icon: IdCard, tone: "danger", ready: true },
  roster: { label: "Roster", description: "Shifts and on-call", href: "/roster", icon: CalendarRange, tone: "violet", ready: true },
  facility: { label: "Add a facility", description: "A sub hospital or clinic", href: "/admin/facilities", icon: Building2, tone: "brand", ready: true },
  addStaff: { label: "Add staff member", description: "Give them a role and facilities", href: "/admin/users?add=1", icon: UserPlus, tone: "brand", ready: true },
  users: { label: "Users and roles", description: "Change access, two-factor", href: "/admin/users", icon: UserCog, tone: "violet", ready: true },
  till: { label: "Cafeteria till", description: "Sell to staff and visitors", href: "/cafeteria?tab=till", icon: UtensilsCrossed, tone: "brand", ready: true },
  wardMeals: { label: "Ward meals", description: "Diets and meal rounds", href: "/cafeteria?tab=meals", icon: Soup, tone: "violet", ready: true },
  menu: { label: "Menu", description: "Sold out and prices", href: "/cafeteria", icon: UtensilsCrossed, tone: "info", ready: true },
  ambulanceBoard: { label: "Ambulance board", description: "Log a call, send an ambulance", href: "/ambulance", icon: Siren, tone: "danger", ready: true },
  myTrip: { label: "My trip", description: "Status, vitals and handover", href: "/ambulance", icon: Siren, tone: "danger", ready: true },
  mortuary: { label: "Mortuary", description: "Receive, clear and release bodies", href: "/deaths", icon: ClipboardList, tone: "brand", ready: true },
  injections: { label: "Injection clinic", description: "Booked injections due today", href: "/injections", icon: ClipboardCheck, tone: "info", ready: true },
  countersign: { label: "Countersign certificates", description: "Death certificates waiting for you", href: "/deaths?tab=register", icon: ClipboardCheck, tone: "danger", ready: true },
  deathRegister: { label: "Death register", description: "Certificates and causes", href: "/deaths?tab=register", icon: ClipboardCheck, tone: "info", ready: true },
  qualityLog: { label: "Incidents and feedback", description: "Log, assign and close cases", href: "/quality", icon: ClipboardList, tone: "brand", ready: true },
  qualityMeasures: { label: "How care is going", description: "Waiting, medicines, warning scores", href: "/quality", icon: ShieldCheck, tone: "ok", ready: true },
  audit: { label: "Audit log", description: "Who opened which record", href: "/admin/audit", icon: ScrollText, tone: "info", ready: true },
} satisfies Record<string, QuickAction>;

/** Shortcuts for this person. A head (for example the Matron) also gets team shortcuts first. */
export function quickActionsFor(role: RoleId, level: AccessLevel = "staff", medicalDirector = false): QuickAction[] {
  const base = actionsForRole(role);
  // The Medical Director: certificates to countersign, then the doctors' leave and rota
  if (medicalDirector) return [A.countersign, A.leave, A.roster, ...base.filter((a) => a !== A.leave && a !== A.roster)].slice(0, 5);
  if (level !== "head") return base;
  return [A.leave, A.roster, ...base.filter((a) => a !== A.leave && a !== A.roster)].slice(0, 5);
}

function actionsForRole(role: RoleId): QuickAction[] {
  switch (role) {
    case "group-super-admin":
      return [A.facility, A.audit, A.reviewClaims, A.roster];
    case "facility-admin":
      return [A.findPatient, A.wards, A.stock, A.roster];
    case "doctor":
      return [A.nextPatient, A.wardRound, A.findPatient, A.labQueue];
    case "specialist":
      return [A.nextPatient, A.wardRound, A.theatre, A.findPatient];
    case "nurse":
      return [A.triage, A.injections, A.wards, A.wardRound, A.askStore];
    case "pharmacist":
      return [A.dispense, A.askStore];
    case "lab-scientist":
      return [A.labQueue, A.findPatient, A.askStore];
    case "radiographer":
      return [A.imagingQueue, A.findPatient];
    case "front-desk":
      return [A.register, A.book, A.findPatient];
    case "cashier":
      return [A.payment, A.claim, A.findPatient];
    case "administrator":
      return [A.addStaff, A.users, A.licences];
    case "hr-officer":
      return [A.addStaff, A.leave, A.licences, A.roster];
    case "hmo-rep":
      return [A.reviewClaims, A.preAuth];
    case "store-officer":
      return [A.storeRequests, A.stock];
    case "theatre-coordinator":
      return [A.theatre, A.wards, A.askStore];
    case "catering-officer":
      return [A.till, A.wardMeals, A.menu];
    case "dispatcher":
      return [A.ambulanceBoard, A.findPatient];
    case "paramedic":
    case "emt":
    case "ambulance-driver":
      return [A.myTrip];
    case "mortuary-attendant":
      return [A.mortuary, A.deathRegister];
    case "quality-officer":
      return [A.qualityLog, A.qualityMeasures, A.findPatient];
    default:
      return [];
  }
}
