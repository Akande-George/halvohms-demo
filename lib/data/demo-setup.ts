/**
 * Setting up the demo for the visitor's own hospital.
 * The start page asks "Which hospital is this demo for?" and calls setUpDemo().
 * All facility names, codes and ids are then rebuilt from that name.
 */
import { z } from "zod";
import type { HospitalProfile } from "@/lib/types";
import { DEFAULT_HOSPITAL, suggestHospitalCode } from "@/lib/seed";
import { logAudit } from "./audit";
import { getSession } from "./session";
import { readHospitalProfile, reseedForHospital } from "./store";

export const hospitalProfileSchema = z.object({
  name: z.string().trim().min(2, "Enter at least 2 letters").max(60, "Keep it under 60 characters"),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2,4}$/, "Use 2 to 4 letters, for example LH"),
});

export type HospitalProfileInput = z.input<typeof hospitalProfileSchema>;

/** True once the visitor has told us their hospital name (or chosen the Halvo HMS default). */
export function isDemoSetUp(): boolean {
  return readHospitalProfile() !== null;
}

/** The hospital the demo is for. Halvo Hospital until the visitor sets their own. */
export function getHospitalProfile(): HospitalProfile {
  return readHospitalProfile() ?? DEFAULT_HOSPITAL;
}

export { DEFAULT_HOSPITAL, suggestHospitalCode };

/**
 * Save the hospital and rebuild the demo data around it. Earlier demo changes
 * are thrown away, as with "Reset demo data". Throws a ZodError if the input is invalid.
 */
export function setUpDemo(input: HospitalProfileInput): HospitalProfile {
  const profile = hospitalProfileSchema.parse(input);
  reseedForHospital(profile);
  if (getSession()) logAudit({ action: "reset", resourceType: "Database", facilityId: null, summary: `Demo set up for ${profile.name}` });
  return profile;
}

/** Facility names the demo will use for a hospital name, shown as a preview while typing. */
export { facilityNames as previewFacilityNames } from "@/lib/seed/profile";
