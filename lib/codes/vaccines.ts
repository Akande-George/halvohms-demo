/**
 * Vaccines and Nigeria's National Programme on Immunization (NPI) schedule.
 *
 * Codes are CDC CVX codes, the code system FHIR Immunization.vaccineCode
 * uses. MenAfriVac (meningitis A) has no CVX code, so it uses a local code.
 * Routine NPI vaccines are free to the patient, so they are not billed.
 */
import type { Coding } from "@/lib/types";

export type VaccineRoute = "IM" | "SC" | "ID" | "PO";
export type VaccineSite = "left-arm" | "right-arm" | "left-thigh" | "right-thigh" | "mouth";

export interface Vaccine {
  id: string;
  cvx: string;
  name: string;
  /** Short name used on the schedule grid, e.g. "Penta" */
  short: string;
  route: VaccineRoute;
  site: VaccineSite;
  /** Dose volume, for the record, e.g. "0.5 mL" or "2 drops" */
  dose: string;
}

export const VACCINES: Vaccine[] = [
  { id: "bcg", cvx: "19", name: "BCG (tuberculosis)", short: "BCG", route: "ID", site: "left-arm", dose: "0.05 mL" },
  { id: "opv", cvx: "02", name: "Oral polio vaccine (OPV)", short: "OPV", route: "PO", site: "mouth", dose: "2 drops" },
  { id: "hepb", cvx: "08", name: "Hepatitis B, birth dose", short: "Hep B", route: "IM", site: "right-thigh", dose: "0.5 mL" },
  { id: "penta", cvx: "102", name: "Pentavalent (DTP, hepatitis B, Hib)", short: "Penta", route: "IM", site: "left-thigh", dose: "0.5 mL" },
  { id: "pcv", cvx: "133", name: "Pneumococcal conjugate (PCV)", short: "PCV", route: "IM", site: "right-thigh", dose: "0.5 mL" },
  { id: "rota", cvx: "122", name: "Rotavirus (ROTAVAC)", short: "Rota", route: "PO", site: "mouth", dose: "5 drops" },
  { id: "ipv", cvx: "10", name: "Inactivated polio vaccine (IPV)", short: "IPV", route: "IM", site: "left-thigh", dose: "0.5 mL" },
  { id: "measles", cvx: "05", name: "Measles", short: "Measles", route: "SC", site: "left-arm", dose: "0.5 mL" },
  { id: "yf", cvx: "37", name: "Yellow fever", short: "Yellow fever", route: "SC", site: "right-arm", dose: "0.5 mL" },
  { id: "mena", cvx: "MENA", name: "Meningitis A conjugate (MenAfriVac)", short: "Men A", route: "IM", site: "left-thigh", dose: "0.5 mL" },
  { id: "hpv", cvx: "62", name: "Human papillomavirus (HPV)", short: "HPV", route: "IM", site: "left-arm", dose: "0.5 mL" },
  { id: "td", cvx: "09", name: "Tetanus and diphtheria (Td)", short: "Td", route: "IM", site: "left-arm", dose: "0.5 mL" },
];

/** Who a schedule dose is for */
export type ScheduleGroup = "child" | "girl" | "pregnancy";

export interface ScheduleDose {
  /** e.g. "penta-2" */
  id: string;
  vaccineId: string;
  doseNumber: number;
  group: ScheduleGroup;
  /** Children: age in days when the dose is due. Pregnancy: days after the previous Td dose. */
  dueAgeDays: number;
  /** Shown as the column heading, e.g. "6 weeks" */
  visit: string;
}

const dose = (vaccineId: string, doseNumber: number, dueAgeDays: number, visit: string, group: ScheduleGroup = "child"): ScheduleDose => ({
  id: `${vaccineId}-${doseNumber}`,
  vaccineId,
  doseNumber,
  group,
  dueAgeDays,
  visit,
});

/** The NPI routine schedule. Birth doses of OPV and hepatitis B are dose 0, as on the Nigerian child health card. */
export const NPI_SCHEDULE: ScheduleDose[] = [
  dose("bcg", 1, 0, "At birth"),
  dose("opv", 0, 0, "At birth"),
  dose("hepb", 0, 0, "At birth"),
  dose("penta", 1, 42, "6 weeks"),
  dose("pcv", 1, 42, "6 weeks"),
  dose("opv", 1, 42, "6 weeks"),
  dose("rota", 1, 42, "6 weeks"),
  dose("penta", 2, 70, "10 weeks"),
  dose("pcv", 2, 70, "10 weeks"),
  dose("opv", 2, 70, "10 weeks"),
  dose("rota", 2, 70, "10 weeks"),
  dose("penta", 3, 98, "14 weeks"),
  dose("pcv", 3, 98, "14 weeks"),
  dose("opv", 3, 98, "14 weeks"),
  dose("rota", 3, 98, "14 weeks"),
  dose("ipv", 1, 98, "14 weeks"),
  dose("measles", 1, 274, "9 months"),
  dose("yf", 1, 274, "9 months"),
  dose("mena", 1, 274, "9 months"),
  dose("measles", 2, 456, "15 months"),
  // Girls aged 9 to 14 get one HPV dose (Nigeria moved to a single dose in 2023)
  dose("hpv", 1, 9 * 365, "9 to 14 years", "girl"),
  // Pregnant women: Td1 at the first antenatal visit, Td2 four weeks later
  dose("td", 1, 0, "First antenatal visit", "pregnancy"),
  dose("td", 2, 28, "4 weeks after Td1", "pregnancy"),
];

/** Childhood doses only count for children under 5; HPV stops at 15. */
export const CHILD_SCHEDULE_MAX_DAYS = 5 * 365;
export const HPV_MAX_AGE_YEARS = 14;
/** A dose stays "due" for this many days, then it is "overdue" */
export const DUE_WINDOW_DAYS = 28;

export function findVaccine(id: string): Vaccine | undefined {
  return VACCINES.find((v) => v.id === id);
}

export function findScheduleDose(id: string): ScheduleDose | undefined {
  return NPI_SCHEDULE.find((d) => d.id === id);
}

export function vaccineCoding(vaccine: Vaccine): Coding {
  return { system: vaccine.cvx === "MENA" ? "LOCAL" : "CVX", code: vaccine.cvx, display: vaccine.name };
}

/** "Penta 2", "OPV 0", "BCG" */
export function doseLabel(d: ScheduleDose): string {
  const v = findVaccine(d.vaccineId)!;
  const single = NPI_SCHEDULE.filter((x) => x.vaccineId === d.vaccineId).length === 1;
  return single ? v.short : `${v.short} ${d.doseNumber}`;
}

export const SITE_LABEL: Record<VaccineSite, string> = {
  "left-arm": "Left upper arm",
  "right-arm": "Right upper arm",
  "left-thigh": "Left thigh",
  "right-thigh": "Right thigh",
  mouth: "By mouth",
};

export const ROUTE_LABEL: Record<VaccineRoute, string> = {
  IM: "Into the muscle",
  SC: "Under the skin",
  ID: "Into the skin",
  PO: "By mouth",
};
