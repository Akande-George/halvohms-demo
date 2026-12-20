/**
 * Sidebar menu. Each item names the permission resource it needs, so the
 * sidebar only shows what the signed-in role may open.
 * `ready: false` items are modules coming in a later phase: shown greyed out.
 */
import type { LucideIcon } from "lucide-react";
import {
  Baby,
  BedDouble,
  Boxes,
  Building2,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  CalendarRange,
  ChartColumn,
  ClipboardList,
  FlaskConical,
  IdCard,
  LayoutDashboard,
  Pill,
  Receipt,
  Route,
  ScanLine,
  Scissors,
  Syringe,
  ScrollText,
  ShieldCheck,
  UserCog,
  Users,
  Network,
  UtensilsCrossed,
  ClipboardPen,
  Signature,
  Ambulance,
  Flower2,
  MessagesSquare,
  Megaphone,
  CircleHelp,
  Droplet,
} from "lucide-react";
import type { Resource } from "@/lib/permissions";

export interface NavItem {
  label: string;
  href: string;
  /** Leave out to show the item to every signed-in role (for example the guide). */
  resource?: Resource;
  icon: LucideIcon;
  ready: boolean;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const NAV: NavGroup[] = [
  {
    label: "Overview",
    items: [
      { label: "Dashboard", href: "/dashboard", resource: "dashboard", icon: LayoutDashboard, ready: true },
      { label: "Guided journey", href: "/journey", resource: "dashboard", icon: Route, ready: true },
      { label: "My tasks", href: "/tasks", resource: "tasks", icon: ClipboardList, ready: true },
      { label: "How to use", href: "/help", icon: CircleHelp, ready: true },
      { label: "My leave and attendance", href: "/my-leave", resource: "leave", icon: CalendarCheck, ready: true },
    ],
  },
  {
    label: "Communication",
    items: [
      { label: "Messages", href: "/messages", resource: "messages", icon: MessagesSquare, ready: true },
      { label: "Announcements", href: "/announcements", resource: "announcements", icon: Megaphone, ready: true },
    ],
  },
  {
    label: "Patient care",
    items: [
      { label: "Patients", href: "/patients", resource: "patients", icon: Users, ready: true },
      { label: "Queue", href: "/queue", resource: "queue", icon: CalendarClock, ready: true },
      { label: "Appointments", href: "/appointments", resource: "appointments", icon: CalendarDays, ready: true },
      { label: "Laboratory", href: "/lab", resource: "lab-orders", icon: FlaskConical, ready: true },
      { label: "Blood bank", href: "/blood-bank", resource: "blood-bank", icon: Droplet, ready: true },
      { label: "Imaging", href: "/imaging", resource: "imaging", icon: ScanLine, ready: true },
      { label: "Pharmacy", href: "/pharmacy", resource: "dispensing", icon: Pill, ready: true },
      { label: "Wards and beds", href: "/wards", resource: "inpatient", icon: BedDouble, ready: true },
      { label: "Ward rounds", href: "/wards/round", resource: "clinical-notes", icon: ClipboardPen, ready: true },
      { label: "To co-sign", href: "/cosign", resource: "cosign", icon: Signature, ready: true },
      { label: "Quality and safety", href: "/quality", resource: "quality", icon: ShieldCheck, ready: true },
      { label: "Ambulance", href: "/ambulance", resource: "ambulance", icon: Ambulance, ready: true },
      { label: "Deaths and mortuary", href: "/deaths", resource: "death-records", icon: Flower2, ready: true },
      { label: "Theatre", href: "/theatre", resource: "theatre", icon: Scissors, ready: true },
      { label: "Maternity", href: "/maternity", resource: "maternity", icon: Baby, ready: true },
      { label: "Immunisation", href: "/immunisations", resource: "immunisations", icon: Syringe, ready: true },
      { label: "Injection clinic", href: "/injections", resource: "medication-administration", icon: CalendarClock, ready: true },
    ],
  },
  {
    label: "Finance",
    items: [
      { label: "Billing", href: "/billing", resource: "billing", icon: Receipt, ready: true },
      { label: "Insurance and claims", href: "/insurance", resource: "insurance", icon: ShieldCheck, ready: true },
    ],
  },
  {
    label: "Operations",
    items: [
      { label: "Inventory", href: "/inventory", resource: "inventory", icon: Boxes, ready: true },
      { label: "Staff and HR", href: "/hr", resource: "hr", icon: IdCard, ready: true },
      { label: "Roster and on-call", href: "/roster", resource: "roster", icon: CalendarRange, ready: true },
      { label: "Cafeteria", href: "/cafeteria", resource: "cafeteria", icon: UtensilsCrossed, ready: true },
    ],
  },
  {
    label: "Administration",
    items: [
      { label: "Facilities", href: "/admin/facilities", resource: "facilities", icon: Building2, ready: true },
      { label: "Users and roles", href: "/admin/users", resource: "users", icon: UserCog, ready: true },
      { label: "Departments", href: "/admin/departments", resource: "hr", icon: Network, ready: true },
      { label: "Reports", href: "/reports", resource: "reports", icon: ChartColumn, ready: true },
      { label: "Audit log", href: "/admin/audit", resource: "audit-log", icon: ScrollText, ready: true },
    ],
  },
];
